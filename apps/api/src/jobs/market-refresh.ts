import { Hono } from 'hono';
import type { AppEnv, Env } from '../lib/env.js';
import { ApiError } from '../lib/errors.js';
import { serviceClient } from '../lib/supabase.js';
import { safeEqual, syncMarket } from '../services/market.js';

export const internalJobs = new Hono<AppEnv>();

export const marketSyncEnabled = (env: Env) => env.MARKET_SYNC_ENABLED === 'true';

/**
 * GET /api/internal/jobs/market-refresh
 * Autenticação: `Authorization: Bearer <CRON_SECRET>`. Desligado fora de produção
 * (MARKET_SYNC_ENABLED=false), para previews não escreverem em bases alheias.
 */
internalJobs.get('/market-refresh', async (c) => {
  const secret = c.env.CRON_SECRET;
  const auth = c.req.header('Authorization') ?? '';
  if (!secret || secret.length < 32 || !safeEqual(auth, `Bearer ${secret}`)) {
    throw new ApiError(401, 'unauthorized', 'Não autorizado.');
  }
  if (!marketSyncEnabled(c.env)) throw new ApiError(409, 'job_disabled', 'Sincronização de mercado desativada neste ambiente.');
  const result = await syncMarket(serviceClient(c.env), 'http');
  return c.json(result, result.status === 'failed' ? 502 : 200);
});

/** Handler do Cron Trigger do Cloudflare (mesma rotina, sem passar por HTTP). */
export async function runScheduledMarketRefresh(env: Env): Promise<void> {
  if (!marketSyncEnabled(env)) {
    console.log(JSON.stringify({ level: 'info', job: 'market-refresh', skipped: 'disabled' }));
    return;
  }
  const result = await syncMarket(serviceClient(env), 'cron');
  console.log(JSON.stringify({ level: result.status === 'failed' ? 'error' : 'info', job: 'market-refresh', status: result.status, runId: result.runId }));
  if (result.status === 'failed') throw new Error('market-refresh falhou'); // marca a execução como falha no painel
}
