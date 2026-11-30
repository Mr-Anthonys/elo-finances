import { describe, expect, it } from 'vitest';
import { buildInsights, annualRate, type InsightContext } from '../src/insights/index.js';

const selic = { value: '13.75', referenceDate: '2026-11-26', fetchedAt: '2026-11-26T10:00:00Z', sourceUrl: 'x' };
const ctx = (over: Partial<InsightContext> = {}): InsightContext => ({
  today: '2026-11-26', completeMonths: [], transactionCount: 0, available: '0.00',
  billsNext30: { total: '0.00', count: 0 }, expectedIncomeNext30: '0.00', goals: [], investments: [],
  emergencyMonthsTarget: null, riskTolerance: null, market: { selic: null, ipca12m: null, cdi: null }, ...over,
});

describe('insights', () => {
  it('sem dados suficientes não faz diagnóstico categórico', () => {
    const list = buildInsights(ctx());
    expect(list[0]!.id).toBe('setup');
    expect(list.some((i) => i.id === 'reserve' || i.id === 'cashflow' || i.id.startsWith('debt-'))).toBe(false);
  });
  it('cada orientação explica por que apareceu e cita a referência de mercado', () => {
    const list = buildInsights(ctx({
      transactionCount: 40,
      completeMonths: [{ month: '2026-10', income: '12000', expense: '7000', essentialExpense: '4000' }],
      goals: [{ name: 'Reserva', kind: 'emergency', targetAmount: '30000', allocated: '24000', targetDate: '2027-04-01', priority: 1, debtBalance: null, debtRate: null, debtRateUnit: null }],
      market: { selic, ipca12m: null, cdi: null },
    }));
    for (const i of list) expect(i.why.length).toBeGreaterThan(5);
    const reserve = list.find((i) => i.id === 'reserve')!;
    expect(reserve.body).toContain('80%');
    expect(reserve.dataUsed.some((d) => d.label === 'Meta Selic' && d.reference?.includes('26/11/2026'))).toBe(true);
    expect(reserve.sources.length).toBeGreaterThan(0);
  });
  it('dívida cara acima da Selic vira prioridade', () => {
    expect(annualRate('2', 'monthly').toDecimalPlaces(2).toString()).toBe('26.82');
    const list = buildInsights(ctx({
      transactionCount: 40,
      completeMonths: [{ month: '2026-10', income: '1', expense: '1', essentialExpense: '1' }],
      goals: [{ name: 'Cartão', kind: 'debt', targetAmount: '5000', allocated: '0', targetDate: '2027-06-01', priority: 1, debtBalance: '5000', debtRate: '8', debtRateUnit: 'monthly' }],
      market: { selic, ipca12m: null, cdi: null },
    }));
    expect(list[0]!.id).toBe('debt-Cartão');
  });
  it('dívida sem taxa pede o CET, sem inventar custo', () => {
    const list = buildInsights(ctx({ goals: [{ name: 'Empréstimo', kind: 'debt', targetAmount: '5000', allocated: '0', targetDate: '2027-06-01', priority: 1, debtBalance: null, debtRate: null, debtRateUnit: null }] }));
    expect(list.find((i) => i.id === 'debt-missing-Empréstimo')).toBeTruthy();
  });
  it('compromissos acima do caixa', () => {
    const list = buildInsights(ctx({ available: '500.00', billsNext30: { total: '2000.00', count: 3 }, expectedIncomeNext30: '1000.00' }));
    expect(list.find((i) => i.id === 'cashflow')).toBeTruthy();
  });
  it('sem cotação, nenhuma referência de mercado aparece', () => {
    const list = buildInsights(ctx({ transactionCount: 40, completeMonths: [{ month: '2026-10', income: '1', expense: '1', essentialExpense: '1' }], emergencyMonthsTarget: 6 }));
    expect(list.flatMap((i) => i.dataUsed).some((d) => d.label === 'Meta Selic')).toBe(false);
  });
});
