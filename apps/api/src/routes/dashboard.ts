import { Hono } from 'hono';
import { z } from 'zod';
import { yearMonth } from '@elo/shared/schemas';
import { addMonths, monthOf, monthRange } from '@elo/shared/dates';
import { add, money } from '@elo/shared/money';
import type { AppEnv } from '../lib/env.js';
import { parseQuery, unwrap } from '../lib/util.js';
import { TX_COLUMNS, toGoal, toOccurrence, toTransaction } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';
import { ensureOccurrences } from '../services/bills.js';
import { loadInvoices } from './cards.js';
import Decimal from 'decimal.js';

export const dashboard = new Hono<AppEnv>();

const query = z.object({ month: yearMonth.optional(), person: z.uuid().optional() });

dashboard.get('/dashboard', async (c) => {
  const q = parseQuery(c, query);
  const ctx = await householdCtx(c);
  const month = q.month ?? monthOf(ctx.today);
  const db = c.get('db');
  await ensureOccurrences(c, monthOf(ctx.today) < month ? monthOf(ctx.today) : month, month > monthOf(ctx.today) ? month : addMonths(monthOf(ctx.today), 1));
  const r = monthRange(month);

  let recentQ = db.from('v_transactions').select(TX_COLUMNS).eq('status', 'confirmed').in('kind', ['income', 'expense', 'transfer', 'contribution', 'redemption'])
    .gte('event_date', r.start).lt('event_date', r.endExclusive);
  if (q.person) recentQ = recentQ.eq('created_by_person_id', q.person);
  let upcomingQ = db.from('v_bill_occurrences').select('*').eq('status', 'pending').lt('due_date', r.endExclusive).order('due_date');
  // Pendências de meses anteriores continuam aparecendo (vencidas); meses futuros só até o fim do mês filtrado.
  if (month > monthOf(ctx.today)) upcomingQ = upcomingQ.gte('competence', month);
  if (q.person) upcomingQ = upcomingQ.eq('responsible_person_id', q.person);

  const [summary, recent, upcoming, goals] = await Promise.all([
    db.rpc('dashboard_summary', { p_month: month, p_person: q.person ?? null }),
    recentQ.order('event_date', { ascending: false }).order('created_at', { ascending: false }).limit(5),
    upcomingQ.limit(50),
    db.from('v_goals').select('*').eq('status', 'active').order('priority').order('target_date').limit(3),
  ]);
  const s = unwrap(summary);
  const up = unwrap(upcoming).map(toOccurrence);
  // Faturas de cartão com saldo a pagar e vencimento até o fim do mês filtrado.
  const invoices = (await loadInvoices(c, addMonths(month, -3), month))
    .filter((i) => new Decimal(i.remaining).greaterThan(0) && i.due < r.endExclusive && (month <= monthOf(ctx.today) || i.month >= month));
  const invoicesDue = add(...invoices.filter((i) => i.due >= ctx.today).map((i) => i.remaining));
  // Previsão de mês futuro também desconta as faturas ainda não pagas.
  const closing = s.closingKind === 'future' ? add(s.closingBalance, new Decimal(invoicesDue).negated()) : money(s.closingBalance);
  return c.json({
    ...s,
    availableNow: money(s.availableNow),
    closingBalance: closing,
    income: money(s.income),
    expense: money(s.expense),
    contributions: money(s.contributions),
    previous: { ...s.previous, income: money(s.previous.income), expense: money(s.previous.expense) },
    recent: unwrap(recent).map(toTransaction),
    upcoming: up.slice(0, 4),
    upcomingCount: up.length,
    upcomingTotal: add(...up.map((o) => o.expectedAmount), ...invoices.map((i) => i.remaining)),
    upcomingInvoices: invoices,
    goals: unwrap(goals).map((g: Record<string, unknown>) => toGoal(g, ctx.today)),
  });
});
