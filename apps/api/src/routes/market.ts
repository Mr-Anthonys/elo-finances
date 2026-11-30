import { Hono } from 'hono';
import type { Context } from 'hono';
import { buildInsights, type InsightContext, type MarketPoint } from '@elo/shared/insights';
import { addDays, addMonths, monthOf } from '@elo/shared/dates';
import { add, money } from '@elo/shared/money';
import type { MarketIndicatorDTO } from '@elo/shared/types';
import type { AppEnv } from '../lib/env.js';
import { unwrap } from '../lib/util.js';
import { toAccount, toGoal } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';
import { ensureOccurrences } from '../services/bills.js';
import { loadInvoices } from './cards.js';
import Decimal from 'decimal.js';

export const market = new Hono<AppEnv>();

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function loadMarket(c: Context<AppEnv>): Promise<MarketIndicatorDTO[]> {
  const rows: Row[] = unwrap(await c.get('db').from('v_market_latest').select('*'));
  return rows.map((r) => ({
    code: r.code,
    name: r.name,
    unit: r.unit,
    periodicity: r.periodicity,
    value: r.value ?? null,
    referenceDate: r.ref_date ?? null,
    fetchedAt: r.fetched_at ?? null,
    sourceUrl: r.source_url,
    lastSync: r.last_run
      ? { status: r.last_run.status, finishedAt: r.last_run.finishedAt, message: r.last_run.status === 'success' ? null : 'A última atualização automática não foi concluída. Exibimos o último dado válido.' }
      : null,
  }));
}

market.get('/market', async (c) => c.json({ indicators: await loadMarket(c) }));

const point = (m: MarketIndicatorDTO | undefined): MarketPoint | null =>
  m && m.value && m.referenceDate && m.fetchedAt ? { value: m.value, referenceDate: m.referenceDate, fetchedAt: m.fetchedAt, sourceUrl: m.sourceUrl } : null;

/** Orientações calculadas pelo motor determinístico com os dados reais do casal. */
market.get('/insights', async (c) => {
  const ctx = await householdCtx(c);
  const db = c.get('db');
  const thisMonth = monthOf(ctx.today);
  await ensureOccurrences(c, thisMonth, addMonths(thisMonth, 1));
  const limit30 = addDays(ctx.today, 30);

  const [totals, count, accountsRes, bills, payrolls, goalsRes, indicators] = await Promise.all([
    db.rpc('monthly_totals', { p_from: addMonths(thisMonth, -3), p_to: addMonths(thisMonth, -1) }),
    db.from('financial_events').select('id', { count: 'exact', head: true }).eq('status', 'confirmed').in('kind', ['income', 'expense']),
    db.from('v_accounts').select('*').eq('archived', false),
    db.from('v_bill_occurrences').select('expected_amount').eq('status', 'pending').lte('due_date', limit30),
    db.from('v_payrolls').select('net').eq('status', 'saved').gte('expected_pay_date', ctx.today).lte('expected_pay_date', limit30),
    db.from('v_goals').select('*').eq('status', 'active'),
    loadMarket(c),
  ]);
  const months: Row[] = unwrap(totals);
  const accounts = unwrap(accountsRes).map(toAccount);
  const invoicesSoon = (await loadInvoices(c, addMonths(thisMonth, -2), addMonths(thisMonth, 1)))
    .filter((i) => new Decimal(i.remaining).greaterThan(0) && i.due <= limit30);
  const billRows: Row[] = [...unwrap(bills), ...invoicesSoon.map((i) => ({ expected_amount: i.remaining }))];
  const goals = unwrap(goalsRes).map((g: Row) => toGoal(g, ctx.today));
  const byCode = new Map(indicators.map((i) => [i.code, i]));
  const prefs = ctx.preferences as { emergencyMonths?: number | null; riskTolerance?: InsightContext['riskTolerance'] };

  const input: InsightContext = {
    today: ctx.today,
    completeMonths: months.filter((m) => m.count > 0).map((m) => ({ month: m.month, income: m.income, expense: m.expense, essentialExpense: m.essentialExpense })),
    transactionCount: count.count ?? 0,
    available: add(...accounts.filter((a) => a.kind === 'cash').map((a) => a.balance)),
    billsNext30: { total: add(...billRows.map((b) => b.expected_amount)), count: billRows.length },
    expectedIncomeNext30: add(...unwrap(payrolls).map((p: Row) => p.net)),
    goals: goals.map((g) => ({
      name: g.name, kind: g.kind, targetAmount: g.targetAmount, allocated: money(g.allocated), targetDate: g.targetDate, priority: g.priority,
      debtBalance: g.debtBalance, debtRate: g.debtRate, debtRateUnit: g.debtRateUnit,
    })),
    investments: accounts.filter((a) => a.kind === 'investment').map((a) => ({ name: a.name, subtype: a.subtype, value: a.balance, liquidity: a.liquidity })),
    emergencyMonthsTarget: prefs.emergencyMonths ?? null,
    riskTolerance: prefs.riskTolerance ?? null,
    market: { selic: point(byCode.get('selic_meta')), ipca12m: point(byCode.get('ipca_12m')), cdi: point(byCode.get('cdi_anual')) },
  };
  return c.json({
    generatedAt: new Date().toISOString(),
    context: {
      today: ctx.today,
      monthsUsed: input.completeMonths.map((m) => m.month),
      transactionCount: input.transactionCount,
      riskTolerance: input.riskTolerance,
      note: 'Orientações educativas geradas por regras determinísticas com os registros do casal. Não são recomendação individual de investimento.',
    },
    insights: buildInsights(input),
    market: indicators,
  });
});
