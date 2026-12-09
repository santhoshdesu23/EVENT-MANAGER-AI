import { GoogleGenAI, ThinkingLevel, type ThinkingConfig } from '@google/genai';
import type { AiStreamEvent } from '../../src/schemas/index.js';
import { ApiFailure } from './http.js';

export const DEFAULT_CHAIN = [
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-carbon',
  'gemini-3.6-flash',
] as const;
export const DEFAULT_MODEL = DEFAULT_CHAIN[0];
export const FIRST_CHUNK_TIMEOUT_MS = 8_000;
export const IDLE_TIMEOUT_MS = 10_000;
export const MODEL_TIMEOUT_MS = 30_000;
export const MAX_THOUGHT_CHARS = 1_200;

export const COOLDOWN_MS = {
  quota: 60_000,
  busy: 30_000,
  slow: 300_000,
  retired: 3_600_000,
} as const;

const blockedUntil = new Map<string, number>();

export function resetModelHealth(): void {
  blockedUntil.clear();
}

export function modelChain(): string[] {
  const configured = (process.env.GEMINI_MODEL ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  return [...new Set([...configured, ...DEFAULT_CHAIN])];
}

const availableAt = (model: string) => blockedUntil.get(model) ?? 0;

function attemptOrder(now: number): string[] {
  const chain = modelChain();
  const ready = chain.filter((model) => availableAt(model) <= now);
  return ready.length > 0 ? ready : [...chain].sort((a, b) => availableAt(a) - availableAt(b));
}

function cooldownFor(error: unknown): number | null {
  if (error instanceof AttemptTimeout) return COOLDOWN_MS.slow;
  const status =
    typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
  if (status === 429) return COOLDOWN_MS.quota;
  if (status === 500 || status === 503) return COOLDOWN_MS.busy;
  if (status === 404) return COOLDOWN_MS.retired;
  return null;
}

export function thinkingFor(model: string): ThinkingConfig {
  return model.startsWith('gemini-2.5')
    ? { includeThoughts: true, thinkingBudget: 512 }
    : { includeThoughts: true, thinkingLevel: ThinkingLevel.MEDIUM };
}

class AttemptTimeout extends Error {}
class CancelledError extends Error {}

export interface ModelRequest {
  system: string;
  user: string;
  jsonSchema: Record<string, unknown>;
  onEvent?: (event: AiStreamEvent) => void;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** One streamed attempt bounded against an absolute attemptDeadline so slow drips cannot exceed budget. */
async function attempt(
  ai: GoogleGenAI,
  model: string,
  request: ModelRequest,
  attemptDeadline: number,
): Promise<string> {
  const controller = new AbortController();
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let fail: (error: Error) => void;
  const silent = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const onAbort = () => {
    controller.abort();
    fail(new CancelledError());
  };
  request.signal?.addEventListener('abort', onAbort, { once: true });

  const arm = (ms: number) => {
    clearTimeout(watchdog);
    const left = Math.max(0, attemptDeadline - Date.now());
    if (left === 0) {
      controller.abort();
      fail(new AttemptTimeout());
      return;
    }
    watchdog = setTimeout(
      () => {
        controller.abort();
        fail(new AttemptTimeout());
      },
      Math.min(ms, left),
    );
  };

  const run = async () => {
    const stream = await ai.models.generateContentStream({
      model,
      contents: request.user,
      config: {
        systemInstruction: request.system,
        responseMimeType: 'application/json',
        responseJsonSchema: request.jsonSchema,
        temperature: 0.4,
        thinkingConfig: thinkingFor(model),
        abortSignal: controller.signal,
      },
    });
    let text = '';
    for await (const chunk of stream) {
      arm(IDLE_TIMEOUT_MS);
      for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
        if (!part.text) continue;
        if (part.thought) {
          request.onEvent?.({ type: 'thought', text: part.text.slice(0, MAX_THOUGHT_CHARS) });
        } else text += part.text;
      }
    }
    return text;
  };

  arm(FIRST_CHUNK_TIMEOUT_MS);
  try {
    return await Promise.race([run(), silent]);
  } finally {
    clearTimeout(watchdog);
    request.signal?.removeEventListener('abort', onAbort);
  }
}

export async function callModel(request: ModelRequest): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ApiFailure(503, 'AI_UNAVAILABLE');
  const ai = new GoogleGenAI({ apiKey });
  const deadline = Date.now() + (request.timeoutMs ?? MODEL_TIMEOUT_MS);
  let timedOut = false;
  for (const model of attemptOrder(Date.now())) {
    if (request.signal?.aborted) throw new ApiFailure(499, 'INTERNAL');
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const text = await attempt(ai, model, request, deadline);
      blockedUntil.delete(model);
      request.onEvent?.({ type: 'model', model });
      return text;
    } catch (error) {
      if (error instanceof CancelledError) throw new ApiFailure(499, 'INTERNAL');
      if (error instanceof AttemptTimeout) timedOut = true;
      const cooldown = cooldownFor(error);
      if (cooldown !== null) blockedUntil.set(model, Date.now() + cooldown);
    }
  }
  if (timedOut) throw new ApiFailure(504, 'AI_TIMEOUT');
  console.error('gemini: every model failed');
  throw new ApiFailure(503, 'AI_UNAVAILABLE');
}
