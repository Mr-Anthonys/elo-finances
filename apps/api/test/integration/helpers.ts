import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../../src/app.js';
import type { Env } from '../../src/lib/env.js';

/** Lê apps/api/.dev.vars (gerado por `pnpm env:local`). */
export function loadEnv(): Env {
  const file = resolve(import.meta.dirname, '../../.dev.vars');
  const vars: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) vars[m[1]!] = m[2]!;
  }
  return { ...(vars as unknown as Env), APP_ENV: 'test' };
}

export const env = loadEnv();
export const app = createApp();
export const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let seq = 0;
export const idem = () => `test-${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface Couple {
  email: string;
  token: string;
  db: SupabaseClient;
  householdId: string;
  p1: string;
  p2: string;
  cashId: string;
  categories: Record<string, string>;
  api: <T = any>(method: string, path: string, body?: unknown, opts?: { key?: string; token?: string | null }) => Promise<{ status: number; body: T; text: string; headers: Headers }>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export async function callApi(token: string | null, method: string, path: string, body?: unknown, key?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method !== 'GET') headers['Idempotency-Key'] = key ?? idem();
  const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, env);
  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = JSON.parse(text); } catch { /* CSV etc. */ }
  return { status: res.status, body: parsed as any, text, headers: res.headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** Cria um casal real: usuário confirmado no Auth local + onboarding pela API. */
export async function createCouple(label: string, opening = '1000.00', startDate = '2026-01-01'): Promise<Couple> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@teste.elo`;
  const password = `Senha${Math.random().toString(36).slice(2, 10)}9`;
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const anon = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error: e2 } = await anon.auth.signInWithPassword({ email, password });
  if (e2 || !data.session) throw e2 ?? new Error('sem sessão');
  const token = data.session.access_token;
  const onboarding = await callApi(token, 'POST', '/api/v1/household/onboarding', {
    person1: `Ana ${label}`, person2: `Lucas ${label}`, city: 'São Paulo', state: 'SP', openingBalance: opening, startDate,
  });
  if (onboarding.status !== 201) throw new Error(`onboarding ${onboarding.status}: ${onboarding.text}`);
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await callApi(token, 'GET', '/api/v1/me');
  const accounts = await callApi(token, 'GET', '/api/v1/accounts');
  const cats = await callApi(token, 'GET', '/api/v1/categories');
  const categories: Record<string, string> = {};
  for (const c of cats.body) categories[c.name] = c.id;
  return {
    email, token, db,
    householdId: me.body.household.id,
    p1: me.body.household.people[0].id,
    p2: me.body.household.people[1].id,
    cashId: accounts.body.items[0].id,
    categories,
    api: (method, path, body, opts) => callApi(opts?.token === undefined ? token : opts.token, method, path, body, opts?.key),
  };
}

export async function balances(c: Couple) {
  const r = await c.api('GET', '/api/v1/accounts');
  return r.body.totals as { available: string; invested: string; tracked: string; allocated: string };
}
