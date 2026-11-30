import type { Context } from 'hono';
import type { YearMonth } from '@elo/shared/dates';
import type { AppEnv } from '../lib/env.js';
import { unwrap } from '../lib/util.js';

/**
 * Garante (idempotente) as ocorrências mensais no intervalo pedido. Não depende
 * de agendamento: é chamada sob demanda antes de ler contas fixas/dashboard.
 */
export async function ensureOccurrences(c: Context<AppEnv>, from: YearMonth, to: YearMonth): Promise<void> {
  const [a, b] = from <= to ? [from, to] : [to, from];
  unwrap(await c.get('db').rpc('ensure_bill_occurrences', { p_from: `${a}-01`, p_to: `${b}-01` }));
}
