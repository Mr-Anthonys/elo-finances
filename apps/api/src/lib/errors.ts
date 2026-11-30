import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import type { AppEnv } from './env.js';

/**
 * Padrão de erros (docs/ARQUITETURA.md):
 *  401 sessão inválida · 403 sem acesso/sem casal · 404 inexistente (inclusive de outro casal)
 *  409 conflito/duplicidade/saldo · 422 validação · 429 limite · 500 inesperado (sem detalhes)
 */
export class ApiError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const PG_STATUS: Record<string, [ContentfulStatusCode, string]> = {
  PT401: [401, 'unauthorized'],
  PT403: [403, 'forbidden'],
  PT404: [404, 'not_found'],
  PT409: [409, 'conflict'],
  PT422: [422, 'validation_error'],
  '23505': [409, 'conflict'],
  '23503': [422, 'invalid_reference'],
  '23514': [422, 'validation_error'],
  '22P02': [422, 'validation_error'],
  '22007': [422, 'validation_error'],
  '22008': [422, 'validation_error'],
  '42501': [403, 'forbidden'],
  PGRST116: [404, 'not_found'],
};

const SAFE_PG_MESSAGES: Record<string, string> = {
  '23505': 'Este registro já existe.',
  '23503': 'Referência inválida para este casal.',
  '23514': 'Os dados não atendem às regras do registro.',
  '22P02': 'Formato de dado inválido.',
  '22007': 'Data inválida.',
  '22008': 'Data inválida.',
  '42501': 'Sem permissão para esta operação.',
  PGRST116: 'Registro não encontrado.',
};

interface PgLikeError { code?: string; message?: string; details?: string | null; hint?: string | null }

/** Converte erro do Supabase/PostgREST em ApiError (mensagens PTxxx são escritas por nós). */
export function fromDb(error: PgLikeError): ApiError {
  const code = error.code ?? '';
  const mapped = PG_STATUS[code];
  if (!mapped) return new ApiError(500, 'internal_error', 'Não foi possível concluir agora. Tente novamente.');
  const [status, apiCode] = mapped;
  const message = code.startsWith('PT') ? (error.message ?? 'Erro.') : (SAFE_PG_MESSAGES[code] ?? 'Erro de validação.');
  return new ApiError(status, apiCode, message);
}

export function zodFields(err: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

export function errorResponse(c: Context<AppEnv>, err: unknown) {
  const correlationId = c.get('correlationId') ?? crypto.randomUUID();
  let apiErr: ApiError;
  if (err instanceof ApiError) apiErr = err;
  else if (err instanceof ZodError) {
    const fields = zodFields(err);
    apiErr = new ApiError(422, 'validation_error', Object.values(fields)[0] ?? 'Dados inválidos.', fields);
  } else {
    apiErr = new ApiError(500, 'internal_error', 'Não foi possível concluir agora. Tente novamente.');
  }
  if (apiErr.status >= 500) {
    // Log estruturado sem payload financeiro, token ou stack em resposta.
    console.error(JSON.stringify({ level: 'error', correlationId, path: c.req.path, method: c.req.method, error: err instanceof Error ? err.message : String(err) }));
  }
  return c.json({ error: { code: apiErr.code, message: apiErr.message, correlationId, ...(apiErr.fields ? { fields: apiErr.fields } : {}) } }, apiErr.status);
}
