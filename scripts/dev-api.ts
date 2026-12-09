import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';

type Handler = (
  req: {
    method?: string;
    headers: IncomingMessage['headers'];
    body?: unknown;
    socket?: { remoteAddress?: string };
    on?(event: string, listener: () => void): unknown;
  },
  res: {
    status(code: number): unknown;
    json(body: unknown): void;
    setHeader(name: string, value: string): void;
    write(chunk: string): unknown;
    end(): unknown;
    on?(event: string, listener: () => void): unknown;
  },
) => Promise<void>;

const MAX_DEV_READ_BYTES = 128 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on('data', (chunk: Buffer) => {
      if (bytes < MAX_DEV_READ_BYTES) {
        chunks.push(chunk);
        bytes += chunk.length;
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

async function handleApi(
  server: ViteDevServer,
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): Promise<void> {
  const route = /^\/api\/([a-z-]+)(?:\?.*)?$/.exec(req.url ?? '')?.[1];
  if (!route) {
    next();
    return;
  }
  const raw = await readBody(req);
  let body: unknown = raw;
  const contentType = (req.headers['content-type'] ?? '').toLowerCase();
  if (contentType.startsWith('application/json')) {
    try {
      body = raw ? (JSON.parse(raw) as unknown) : {};
    } catch {
      body = raw;
    }
  }
  const reply = (status: number, payload: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
  };
  try {
    const mod = (await server.ssrLoadModule(`/api/${route}.ts`)) as { default?: Handler };
    if (typeof mod.default !== 'function') {
      reply(404, { error: 'NOT_FOUND' });
      return;
    }
    let status = 200;
    const adapter = {
      status(code: number) {
        status = code;
        return adapter;
      },
      json(payload: unknown) {
        reply(status, payload);
      },
      setHeader(name: string, value: string) {
        res.setHeader(name, value);
      },
      write(chunk: string) {
        res.statusCode = status;
        return res.write(chunk);
      },
      end() {
        return res.end();
      },
      on(event: string, listener: () => void) {
        res.on(event, listener);
      },
    };
    await mod.default(
      {
        method: req.method,
        headers: req.headers,
        body,
        socket: { remoteAddress: req.socket.remoteAddress },
        on(event: string, listener: () => void) {
          req.on(event, listener);
        },
      },
      adapter,
    );
  } catch {
    reply(404, { error: 'NOT_FOUND' });
  }
}

const ENV_KEYS = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEY_1',
  'GEMINI_API_KEY_2',
  'GEMINI_API_KEY_3',
  'GEMINI_MODEL',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
] as const;

/** Serves /api/* from the same handlers Vercel runs, so `npm run dev` works end to end. */
export function devApi(): Plugin {
  return {
    name: 'event-manager-ai-dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      const numberedKeys = Object.keys(env).filter((k) => /^GEMINI_API_KEY_\d+$/.test(k));
      for (const key of new Set([...ENV_KEYS, ...numberedKeys])) {
        if (env[key] && !process.env[key]) process.env[key] = env[key];
      }
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        void handleApi(server, req, res, next);
      });
    },
  };
}
