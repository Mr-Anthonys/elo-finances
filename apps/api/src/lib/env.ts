import type { SupabaseClient } from '@supabase/supabase-js';

export interface Env {
  APP_ENV: 'development' | 'test' | 'staging' | 'production';
  APP_TIMEZONE: string;
  /** Origens exatas do frontend, separadas por vírgula. */
  WEB_ORIGINS: string;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  /** Somente para o job de mercado (ignora RLS). Nunca usada no CRUD. */
  SUPABASE_SECRET_KEY?: string;
  CRON_SECRET?: string;
  MARKET_SYNC_ENABLED: string;
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export interface Vars {
  correlationId: string;
  userId: string;
  email: string | null;
  /** Cliente Supabase POR REQUISIÇÃO, com o JWT do usuário (RLS aplicada). */
  db: SupabaseClient;
}

export type AppEnv = { Bindings: Env; Variables: Vars };

export function assertEnv(env: Env): void {
  const missing = (['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'WEB_ORIGINS'] as const).filter((k) => !env[k]);
  if (missing.length) throw new Error(`Variáveis ausentes: ${missing.join(', ')}`);
}
