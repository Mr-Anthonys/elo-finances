import type { MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from '../lib/env.js';
import { ApiError } from '../lib/errors.js';
import { anonClient, userClient } from '../lib/supabase.js';

/** Identificador de correlação devolvido em toda resposta (e nos erros). */
export const correlation: MiddlewareHandler<AppEnv> = async (c, next) => {
  const incoming = c.req.header('X-Request-Id');
  const id = incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  c.set('correlationId', id);
  const started = Date.now();
  await next();
  c.header('X-Request-Id', id);
  // Log técnico: sem token, sem corpo, sem valores financeiros.
  console.log(JSON.stringify({ level: 'info', correlationId: id, method: c.req.method, route: c.req.routePath, status: c.res.status, ms: Date.now() - started }));
};

/** CORS por origens EXATAS (WEB_ORIGINS). CORS não é autorização: a API exige JWT. */
export const corsByEnv: MiddlewareHandler<AppEnv> = (c, next) => {
  const allowed = new Set((c.env.WEB_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  return cors({
    origin: (origin) => (allowed.has(origin) ? origin : null),
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposeHeaders: ['X-Request-Id', 'Content-Disposition'],
    maxAge: 600,
    credentials: false,
  })(c, next);
};

/** Dados privados nunca vão para cache público/CDN. */
export const noStore: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Authorization, Origin');
};

/**
 * Valida o access token com getClaims (verifica assinatura via JWKS, emissor e
 * expiração; com chave simétrica legada, consulta o Auth). Nunca usa getSession()
 * nem decode simples como prova de identidade.
 */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
  if (!match) throw new ApiError(401, 'unauthorized', 'Sessão inválida. Entre novamente.');
  const token = match[1]!;
  const { data, error } = await anonClient(c.env).auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== 'authenticated') {
    throw new ApiError(401, 'unauthorized', 'Sessão inválida ou expirada. Entre novamente.');
  }
  c.set('userId', claims.sub);
  c.set('email', typeof claims.email === 'string' ? claims.email : null);
  c.set('db', userClient(c.env, token));
  await next();
};

/** Limite por usuário via binding de Rate Limiting do Cloudflare (distribuído). */
export const rateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  const limiter = c.env.RATE_LIMITER;
  if (limiter) {
    const key = c.get('userId') ?? c.req.header('CF-Connecting-IP') ?? 'anonymous';
    const { success } = await limiter.limit({ key });
    if (!success) throw new ApiError(429, 'rate_limited', 'Muitas requisições em pouco tempo. Aguarde alguns segundos.');
  }
  await next();
};
