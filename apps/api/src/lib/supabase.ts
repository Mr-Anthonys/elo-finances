import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from './env.js';

const base = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } as const;

/**
 * Cliente POR REQUISIÇÃO: chave publishable + JWT do usuário no Authorization.
 * Todas as consultas passam pela RLS como o usuário autenticado.
 * Nunca é compartilhado entre requisições/usuários.
 */
export function userClient(env: Env, accessToken: string): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    ...base,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/** Cliente sem sessão, usado apenas para verificar o JWT (getClaims). */
export function anonClient(env: Env): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, base);
}

/**
 * Cliente privilegiado (chave secreta, ignora RLS). Uso EXCLUSIVO do job de
 * mercado, que escreve em tabelas compartilhadas somente-leitura para usuários.
 */
export function serviceClient(env: Env): SupabaseClient {
  if (!env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY não configurada.');
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, base);
}
