/**
 * Entrypoint do Worker `elo-api` no Cloudflare.
 *  - fetch: API REST (Hono) — /health, /api/v1/*, /api/internal/jobs/*
 *  - scheduled: Cron Trigger (somente em produção, ver wrangler.jsonc)
 * Sem estado em memória entre requisições, sem timers, sem disco.
 */
import { createApp } from './app.js';
import type { Env } from './lib/env.js';
import { runScheduledMarketRefresh } from './jobs/market-refresh.js';

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    void ctx;
    // await (e não waitUntil) para que uma falha marque a execução do cron como falha.
    await runScheduledMarketRefresh(env);
  },
} satisfies ExportedHandler<Env>;
