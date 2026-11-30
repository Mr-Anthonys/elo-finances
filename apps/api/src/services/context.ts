import type { Context } from 'hono';
import { todayIn } from '@elo/shared/dates';
import type { AppEnv } from '../lib/env.js';
import { ApiError } from '../lib/errors.js';
import { unwrap, unwrapMaybe } from '../lib/util.js';

export interface HouseholdCtx {
  id: string;
  timezone: string;
  today: string;
  state: string;
  city: string;
  preferences: Record<string, unknown>;
  people: Array<{ id: string; name: string; position: number }>;
}

const cache = new WeakMap<Context<AppEnv>, Promise<HouseholdCtx>>();

/** Casal do usuário autenticado (via RLS), carregado uma vez por requisição. */
export function householdCtx(c: Context<AppEnv>): Promise<HouseholdCtx> {
  let p = cache.get(c);
  if (!p) {
    p = load(c);
    cache.set(c, p);
  }
  return p;
}

async function load(c: Context<AppEnv>): Promise<HouseholdCtx> {
  const db = c.get('db');
  const [hRes, pRes] = await Promise.all([
    db.from('households').select('id,timezone,state,city,preferences').maybeSingle(),
    db.from('household_people').select('id,name,position').order('position'),
  ]);
  const h = unwrapMaybe(hRes);
  if (!h) throw new ApiError(403, 'onboarding_required', 'Conclua o cadastro do casal antes de continuar.');
  return {
    id: h.id,
    timezone: h.timezone,
    today: todayIn(h.timezone),
    state: h.state,
    city: h.city,
    preferences: h.preferences ?? {},
    people: unwrap(pRes),
  };
}

/** Feriados locais cadastrados pelo casal (datas ISO). */
export async function localHolidays(c: Context<AppEnv>): Promise<string[]> {
  const rows = unwrap(await c.get('db').from('household_holidays').select('date'));
  return rows.map((r: { date: string }) => r.date);
}
