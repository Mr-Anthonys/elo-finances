import type { Context } from 'hono';
import type { z } from 'zod';
import type { PostgrestError } from '@supabase/supabase-js';
import { ApiError, fromDb } from './errors.js';
import type { AppEnv } from './env.js';

/** JSON canônico (chaves ordenadas) para o hash de idempotência. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const IDEM_RE = /^[A-Za-z0-9_-]{8,120}$/;

/** Exige `Idempotency-Key` e calcula o hash do pedido (rota + corpo validado). */
export async function idempotency(c: Context<AppEnv>, body: unknown): Promise<{ key: string; hash: string }> {
  const key = c.req.header('Idempotency-Key') ?? '';
  if (!IDEM_RE.test(key)) throw new ApiError(422, 'idempotency_key_required', 'Cabeçalho Idempotency-Key ausente ou inválido.');
  const hash = await sha256(`${c.req.method} ${c.req.routePath} ${c.req.path}\n${canonicalJson(body)}`);
  return { key, hash };
}

export async function parseBody<T extends z.ZodType>(c: Context<AppEnv>, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError(422, 'invalid_json', 'Corpo da requisição inválido.');
  }
  return schema.parse(raw);
}

export function parseQuery<T extends z.ZodType>(c: Context<AppEnv>, schema: T): z.infer<T> {
  return schema.parse(c.req.query());
}

/** Desembrulha a resposta do Supabase; erros viram ApiError. */
export function unwrap<R extends { data: unknown; error: PostgrestError | null }>(res: R): NonNullable<R['data']> {
  if (res.error) throw fromDb(res.error);
  return res.data as NonNullable<R['data']>;
}

/** Para .maybeSingle(): o resultado pode ser null (registro inexistente ou de outro casal). */
export function unwrapMaybe<R extends { data: unknown; error: PostgrestError | null }>(res: R): R['data'] | null {
  if (res.error) throw fromDb(res.error);
  return res.data;
}

export function must<T>(value: T | null | undefined, message = 'Registro não encontrado.'): T {
  if (value === null || value === undefined) throw new ApiError(404, 'not_found', message);
  return value;
}

export function uuidParam(c: Context<AppEnv>, name = 'id'): string {
  const v = c.req.param(name) ?? '';
  // 404 (e não 422) para não revelar se o recurso existe em outro casal.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new ApiError(404, 'not_found', 'Registro não encontrado.');
  return v;
}

/** Remove acentos e escapa curingas para busca em ILIKE. */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}
