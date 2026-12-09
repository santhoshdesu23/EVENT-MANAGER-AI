import { z, type ZodType } from 'zod';
import type { AiStreamEvent } from '../../src/schemas/index.js';
import { ApiFailure } from './http.js';
import { callModel } from './model.js';

const STRIPPED_SCHEMA_KEYS = new Set([
  '$schema',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'pattern',
  'minimum',
  'maximum',
]);

function simplifyValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(simplifyValue);
  if (typeof value === 'object' && value !== null) {
    return simplifyObject(Object.entries(value));
  }
  return value;
}

function simplifyObject(entries: [string, unknown][]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (STRIPPED_SCHEMA_KEYS.has(key)) continue;
    if (key === 'const') {
      out.enum = [value];
      continue;
    }
    out[key] = simplifyValue(value);
  }
  return out;
}

/** Gemini-friendly JSON Schema from a zod schema (strips facets that trigger state-limit 400s). */
export function toJsonSchema(schema: ZodType): Record<string, unknown> {
  return simplifyObject(Object.entries(z.toJSONSchema(schema)));
}

/**
 * Calls the model in JSON mode and validates the result against `schema`.
 * Raw model output never leaves this function unvalidated.
 */
export async function generateJson<T>(options: {
  system: string;
  user: string;
  schema: ZodType<T>;
  onEvent?: (event: AiStreamEvent) => void;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<T> {
  const text = await callModel({
    system: options.system,
    user: options.user,
    jsonSchema: toJsonSchema(options.schema),
    ...(options.onEvent ? { onEvent: options.onEvent } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ApiFailure(502, 'AI_RESPONSE_INVALID');
  }
  const parsed = options.schema.safeParse(raw);
  if (!parsed.success) throw new ApiFailure(502, 'AI_RESPONSE_INVALID');
  return parsed.data;
}
