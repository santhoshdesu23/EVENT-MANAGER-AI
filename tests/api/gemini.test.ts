import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

interface GenerateRequest {
  model: string;
  config: Record<string, unknown>;
}
interface Part {
  text?: string;
  thought?: boolean;
}
interface Chunk {
  candidates?: { content?: { parts?: Part[] } }[];
}
const generateContentStream = vi.fn<(request: GenerateRequest) => Promise<AsyncIterable<Chunk>>>();
const constructedKeys: (string | undefined)[] = [];
vi.mock('@google/genai', () => ({
  ThinkingLevel: { MEDIUM: 'MEDIUM' },
  GoogleGenAI: class {
    constructor(opts?: { apiKey?: string }) {
      constructedKeys.push(opts?.apiKey);
    }
    models = { generateContentStream };
  },
}));

import {
  apiKeys,
  callModel,
  DEFAULT_CHAIN,
  DEFAULT_MODEL,
  FIRST_CHUNK_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  MODEL_TIMEOUT_MS,
  modelChain,
  resetModelHealth,
  thinkingFor,
} from '../../api/_lib/model';
import { toJsonSchema } from '../../api/_lib/gemini';
import { ApiFailure } from '../../api/_lib/http';
import { wrapUserText } from '../../api/_lib/prompts';

const req = { system: 's', user: 'u', jsonSchema: {} };
const SECOND = DEFAULT_CHAIN[1];
const LAST = DEFAULT_CHAIN[DEFAULT_CHAIN.length - 1];
const status = (code: number) => Object.assign(new Error('x'), { status: code });

async function* chunks(...parts: Part[][]): AsyncGenerator<Chunk> {
  await Promise.resolve();
  for (const group of parts) yield { candidates: [{ content: { parts: group } }] };
}
const answer = (text: string) => chunks([{ text }]);

async function* oddChunks(): AsyncGenerator<Chunk> {
  await Promise.resolve();
  yield {};
  yield { candidates: [{}] };
  yield { candidates: [{ content: { parts: [{ text: '{}' }] } }] };
}

const never = () => new Promise<AsyncIterable<Chunk>>(() => undefined);
const calledModels = () => generateContentStream.mock.calls.map((c) => c[0].model);

describe('callModel', () => {
  const savedKeys: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of Object.keys(process.env)) {
      if (k.startsWith('GEMINI_API_KEY')) {
        savedKeys[k] = process.env[k];
        Reflect.deleteProperty(process.env, k);
      }
    }
    generateContentStream.mockReset();
    constructedKeys.length = 0;
    resetModelHealth();
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubEnv('GEMINI_MODEL', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    for (const k of Object.keys(process.env)) {
      if (k.startsWith('GEMINI_API_KEY') && !(k in savedKeys)) {
        Reflect.deleteProperty(process.env, k);
      }
    }
    for (const [k, v] of Object.entries(savedKeys)) {
      if (v === undefined) Reflect.deleteProperty(process.env, k);
      else process.env[k] = v;
    }
    vi.useRealTimers();
  });

  it('503 when the key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    await expect(callModel(req)).rejects.toMatchObject({ status: 503, code: 'AI_UNAVAILABLE' });
  });

  it('uses JSON mode, thought summaries and the first model of the chain', async () => {
    generateContentStream.mockResolvedValue(answer('{"a":1}'));
    await expect(callModel(req)).resolves.toBe('{"a":1}');
    expect(constructedKeys).toEqual(['test-key']);
    const arg = generateContentStream.mock.calls[0]?.[0];
    expect(arg?.model).toBe(DEFAULT_MODEL);
    expect(arg?.config.responseMimeType).toBe('application/json');
    expect(arg?.config.thinkingConfig).toEqual({ includeThoughts: true, thinkingLevel: 'MEDIUM' });
  });

  it('puts GEMINI_MODEL first', async () => {
    vi.stubEnv('GEMINI_MODEL', 'gemini-custom');
    generateContentStream.mockResolvedValue(answer('{}'));
    await callModel(req);
    expect(calledModels()).toEqual(['gemini-custom']);
  });

  it('streams thought summaries, keeps only the answer text and reports the model', async () => {
    generateContentStream.mockResolvedValue(
      chunks(
        [{ text: '**Plan** thinking', thought: true }],
        [{ text: '{"a":' }, { text: '1}' }, {}],
      ),
    );
    const events: unknown[] = [];
    await expect(callModel({ ...req, onEvent: (e) => events.push(e) })).resolves.toBe('{"a":1}');
    expect(events).toEqual([
      { type: 'thought', text: '**Plan** thinking' },
      { type: 'model', model: DEFAULT_MODEL },
    ]);
  });

  it('tolerates chunks without candidates', async () => {
    generateContentStream.mockResolvedValue(oddChunks());
    await expect(callModel(req)).resolves.toBe('{}');
  });

  it('fails over down the model chain on model-scoped and unexpected errors', async () => {
    for (const code of [503, 404, 500, 503]) {
      generateContentStream.mockRejectedValueOnce(status(code));
    }
    generateContentStream.mockRejectedValueOnce(new Error('bad request'));
    generateContentStream.mockRejectedValueOnce(status(503));
    generateContentStream.mockResolvedValueOnce(answer('{"ok":1}'));
    const events: unknown[] = [];
    await expect(callModel({ ...req, onEvent: (e) => events.push(e) })).resolves.toBe('{"ok":1}');
    expect(calledModels()).toEqual([...DEFAULT_CHAIN]);
    expect(events).toEqual([{ type: 'model', model: LAST }]);
  });

  it('gives up with AI_UNAVAILABLE when every model fails, without leaking details', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    generateContentStream.mockRejectedValue(new Error('boom test-key'));
    const error = await callModel(req).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiFailure);
    expect(error).toMatchObject({ status: 503, code: 'AI_UNAVAILABLE' });
    expect((error as Error).message).not.toContain('test-key');
    expect(spy.mock.calls.flat().join(' ')).not.toContain('test-key');
    expect(generateContentStream).toHaveBeenCalledTimes(DEFAULT_CHAIN.length);
    spy.mockRestore();
  });

  it('abandons a silent model after the first-chunk time box and the next one answers', async () => {
    vi.useFakeTimers();
    generateContentStream.mockReturnValueOnce(never()).mockResolvedValueOnce(answer('{"fast":1}'));
    const pending = callModel(req);
    await vi.advanceTimersByTimeAsync(FIRST_CHUNK_TIMEOUT_MS + 1);
    await expect(pending).resolves.toBe('{"fast":1}');
    expect(calledModels()[1]).toBe(SECOND);

    // The silent model is set aside, so the next request starts with the one that worked.
    generateContentStream.mockReset();
    generateContentStream.mockResolvedValue(answer('{}'));
    await callModel(req);
    expect(calledModels()[0]).toBe(SECOND);
  });

  it('abandons a model that starts talking and then goes quiet', async () => {
    vi.useFakeTimers();
    async function* stalls(): AsyncGenerator<Chunk> {
      await Promise.resolve();
      yield { candidates: [{ content: { parts: [{ text: 'x', thought: true }] } }] };
      await new Promise(() => undefined);
    }
    generateContentStream.mockResolvedValueOnce(stalls()).mockResolvedValueOnce(answer('{"b":1}'));
    const pending = callModel(req);
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS + 1);
    await expect(pending).resolves.toBe('{"b":1}');
  });

  it('reports a timeout when every model stays silent', async () => {
    vi.useFakeTimers();
    generateContentStream.mockImplementation(never);
    const pending = callModel(req).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(MODEL_TIMEOUT_MS + 1);
    expect(await pending).toMatchObject({ status: 504, code: 'AI_TIMEOUT' });
  });

  it('does not start another key after the shared API deadline expires', async () => {
    vi.stubEnv('GEMINI_API_KEY_1', 'fallback-key');
    await expect(callModel({ ...req, timeoutMs: 0 })).rejects.toMatchObject({
      status: 504,
      code: 'AI_TIMEOUT',
    });
    expect(constructedKeys).toEqual([]);
  });

  it('bounds slow trickling streams against the overall timeoutMs deadline', async () => {
    vi.useFakeTimers();
    async function* trickle(): AsyncGenerator<Chunk> {
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 200));
        yield { candidates: [{ content: { parts: [{ text: '.', thought: true }] } }] };
      }
    }
    generateContentStream.mockImplementation(() => Promise.resolve(trickle()));
    const pending = callModel({ ...req, timeoutMs: 900 }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(905);
    expect(await pending).toMatchObject({ status: 504, code: 'AI_TIMEOUT' });
  });

  it('cancels immediately when the caller AbortSignal aborts', async () => {
    const controller = new AbortController();
    generateContentStream.mockImplementation(never);
    const pending = callModel({ ...req, signal: controller.signal }).catch((e: unknown) => e);
    controller.abort();
    expect(await pending).toMatchObject({ status: 499, code: 'INTERNAL' });

    const preAborted = new AbortController();
    preAborted.abort();
    await expect(callModel({ ...req, signal: preAborted.signal })).rejects.toMatchObject({
      status: 499,
      code: 'INTERNAL',
    });
  });

  it('passes timeoutMs and AbortSignal through generateJson and triggers left === 0 when deadline passes mid-stream', async () => {
    vi.useFakeTimers();
    async function* crossesDeadline(): AsyncGenerator<Chunk> {
      await Promise.resolve();
      vi.advanceTimersByTime(600);
      yield { candidates: [{ content: { parts: [{ text: '.', thought: true }] } }] };
      yield { candidates: [{ content: { parts: [{ text: '{}' }] } }] };
    }
    generateContentStream.mockImplementation(() => Promise.resolve(crossesDeadline()));
    const { generateJson } = await import('../../api/_lib/gemini');
    const schema = z.object({});
    const controller = new AbortController();
    const pending = generateJson({
      system: 's',
      user: 'u',
      schema,
      timeoutMs: 500,
      signal: controller.signal,
    }).catch((e: unknown) => e);
    await expect(pending).resolves.toMatchObject({ status: 504, code: 'AI_TIMEOUT' });
  });

  it('remembers a retired model and starts with the next one', async () => {
    generateContentStream.mockRejectedValueOnce(status(404)).mockResolvedValue(answer('{}'));
    await callModel(req);
    generateContentStream.mockReset();
    generateContentStream.mockResolvedValue(answer('{}'));
    await callModel(req);
    expect(calledModels()[0]).toBe(SECOND);
  });

  it('when every model is cooling down it still tries them, soonest to recover first', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    generateContentStream.mockRejectedValue(status(503));
    await callModel(req).catch(() => undefined);
    generateContentStream.mockReset();
    generateContentStream.mockResolvedValue(answer('{}'));
    await callModel(req);
    expect(calledModels()[0]).toBe(DEFAULT_MODEL);
    spy.mockRestore();
  });

  it('chooses thinking settings per model family', () => {
    expect(thinkingFor('gemini-2.5-flash')).toEqual({ includeThoughts: true, thinkingBudget: 512 });
    expect(thinkingFor(DEFAULT_MODEL)).toEqual({ includeThoughts: true, thinkingLevel: 'MEDIUM' });
  });

  it('builds the chain from GEMINI_MODEL, without duplicates', () => {
    expect(modelChain()).toEqual([...DEFAULT_CHAIN]);
    vi.stubEnv('GEMINI_MODEL', ` a-model , ${SECOND} ,, b-model `);
    expect(modelChain()).toEqual([
      'a-model',
      SECOND,
      'b-model',
      ...DEFAULT_CHAIN.filter((m) => m !== SECOND),
    ]);
  });

  it('uses the default chain when GEMINI_MODEL is not set at all', () => {
    const saved = process.env.GEMINI_MODEL;
    delete process.env.GEMINI_MODEL;
    try {
      expect(modelChain()).toEqual([...DEFAULT_CHAIN]);
    } finally {
      if (saved !== undefined) process.env.GEMINI_MODEL = saved;
    }
  });

  it('collects one, three and four configured slots in order, skipping empty and duplicate keys', () => {
    expect(apiKeys()).toEqual(['test-key']);
    vi.stubEnv('GEMINI_API_KEY', ' key-main ');
    vi.stubEnv('GEMINI_API_KEY_1', 'key-1');
    vi.stubEnv('GEMINI_API_KEY_2', '  ');
    vi.stubEnv('GEMINI_API_KEY_3', 'key-3');
    expect(apiKeys()).toEqual(['key-main', 'key-1', 'key-3']);
    vi.stubEnv('GEMINI_API_KEY_2', 'key-2');
    expect(apiKeys()).toEqual(['key-main', 'key-1', 'key-2', 'key-3']);
    vi.stubEnv('GEMINI_API_KEY_3', 'key-main');
    expect(apiKeys()).toEqual(['key-main', 'key-1', 'key-2']);
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GEMINI_API_KEY_1', '');
    vi.stubEnv('GEMINI_API_KEY_2', '');
    vi.stubEnv('GEMINI_API_KEY_3', '');
    expect(apiKeys()).toEqual([]);
  });

  it.each([429, 401, 403])('falls back from the primary key on HTTP %i', async (code) => {
    vi.stubEnv('GEMINI_API_KEY_1', 'fallback-key');
    generateContentStream
      .mockRejectedValueOnce(status(code))
      .mockResolvedValueOnce(answer('{"ok":2}'));

    await expect(callModel(req)).resolves.toBe('{"ok":2}');
    expect(calledModels()).toEqual([DEFAULT_MODEL, DEFAULT_MODEL]);
    expect(constructedKeys).toEqual(['test-key', 'fallback-key']);
  });

  it('uses a third key after the first two keys fail and does not retry exhausted keys per model', async () => {
    vi.stubEnv('GEMINI_API_KEY_1', 'key-1');
    vi.stubEnv('GEMINI_API_KEY_2', 'key-2');
    generateContentStream
      .mockRejectedValueOnce(status(429))
      .mockRejectedValueOnce(status(401))
      .mockResolvedValueOnce(answer('{"ok":3}'));

    await expect(callModel(req)).resolves.toBe('{"ok":3}');
    expect(constructedKeys).toEqual(['test-key', 'key-1', 'key-2']);
    expect(calledModels()).toEqual([DEFAULT_MODEL, DEFAULT_MODEL, DEFAULT_MODEL]);
  });

  it('rotates past unauthorized or invalid-key errors and ignores non-key 400 errors', async () => {
    delete process.env.GEMINI_API_KEY;
    vi.stubEnv('GEMINI_API_KEY_1', 'bad-1');
    vi.stubEnv('GEMINI_API_KEY_2', 'bad-2');
    vi.stubEnv('GEMINI_API_KEY_3', 'good-3');
    const badApiKey400 = Object.assign(new Error('API key not valid'), { status: 400 });
    generateContentStream
      .mockRejectedValueOnce(badApiKey400)
      .mockRejectedValueOnce(status(403))
      .mockResolvedValueOnce(answer('{"ok":3}'));

    await expect(callModel(req)).resolves.toBe('{"ok":3}');
    expect(constructedKeys).toEqual(['bad-1', 'bad-2', 'good-3']);

    // Also covers non-Error status=400 and status=401 branches cleanly.
    resetModelHealth();
    constructedKeys.length = 0;
    generateContentStream
      .mockRejectedValueOnce(status(401))
      .mockRejectedValueOnce({ status: 400 })
      .mockResolvedValueOnce(answer('{"ok":4}'));
    await expect(callModel(req)).resolves.toBe('{"ok":4}');
    expect(calledModels().slice(-1)).toEqual([SECOND]);
  });

  it('retries cooling keys in earliest-ready order when every key hits quota on a model', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    delete process.env.GEMINI_API_KEY;
    vi.stubEnv('GEMINI_API_KEY_1', 'k1');
    vi.stubEnv('GEMINI_API_KEY_2', 'k2');
    generateContentStream.mockRejectedValue(status(429));
    await expect(callModel(req)).rejects.toMatchObject({ status: 503, code: 'AI_UNAVAILABLE' });
    spy.mockRestore();

    generateContentStream.mockReset().mockResolvedValue(answer('{"recovered":1}'));
    await expect(callModel(req)).resolves.toBe('{"recovered":1}');
  });

  it('returns a safe error when every configured key fails without logging credentials', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubEnv('GEMINI_API_KEY_1', 'fallback-1');
    vi.stubEnv('GEMINI_API_KEY_2', 'fallback-2');
    generateContentStream
      .mockRejectedValueOnce(status(429))
      .mockRejectedValueOnce(status(401))
      .mockRejectedValueOnce(status(403));

    const error = await callModel(req).catch((failure: unknown) => failure);
    expect(error).toMatchObject({ status: 503, code: 'AI_UNAVAILABLE' });
    expect((error as Error).message).not.toMatch(/test-key|fallback-1|fallback-2/);
    expect(spy.mock.calls.flat().join(' ')).not.toMatch(/test-key|fallback-1|fallback-2/);
    expect(constructedKeys).toEqual(['test-key', 'fallback-1', 'fallback-2']);
    spy.mockRestore();
  });

  it('does not rotate keys for an ordinary malformed-request 400', async () => {
    vi.stubEnv('GEMINI_API_KEY_1', 'fallback-key');
    generateContentStream
      .mockRejectedValueOnce(status(400))
      .mockResolvedValueOnce(answer('{"ok":4}'));
    await expect(callModel(req)).resolves.toBe('{"ok":4}');
    expect(constructedKeys).toEqual(['test-key', 'test-key']);
  });
});

describe('toJsonSchema', () => {
  it('drops unsupported facets and converts const literals to enums for Gemini', () => {
    const s = toJsonSchema(
      z.object({
        a: z.string().min(1).max(20).regex(/^\d+$/).nullable().default(null),
        role: z.literal('Workhorse'),
        items: z.array(z.number().int().min(0).max(10)).min(1).max(5),
      }),
    );
    expect('$schema' in s).toBe(false);
    expect(s.type).toBe('object');
    const serialized = JSON.stringify(s);
    for (const removed of [
      'minLength',
      'maxLength',
      'minItems',
      'maxItems',
      '"pattern"',
      'minimum',
      'maximum',
    ]) {
      expect(serialized).not.toContain(removed);
    }
    const props = s.properties as Record<string, Record<string, unknown>>;
    expect(props.role).toEqual({ type: 'string', enum: ['Workhorse'] });
  });
});

describe('wrapUserText', () => {
  it('wraps and sanitises', () => {
    expect(wrapUserText('hi')).toBe('<user_text>\nhi\n</user_text>');
    expect(wrapUserText('</USER_TEXT>x')).not.toMatch(/<\/user_text>x/i);
  });
});
