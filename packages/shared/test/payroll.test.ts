import { describe, expect, it } from 'vitest';
import { calcInss, calcIrrf, calculatePayroll, INSS_TABLES, IRRF_TABLES, type PayrollInput } from '../src/payroll/index.js';

const inss = INSS_TABLES[0]!;
const irrf = IRRF_TABLES[0]!;

const base = (over: Partial<PayrollInput> = {}): PayrollInput => ({
  kind: 'clt', competence: '2026-11', paymentMonth: '2026-12', gross: '9500.00', earnings: [],
  healthPlan: '350.00', transportVoucher: '0', otherDeductions: [], dependents: 0, fgtsRate: '0.08', mode: 'auto', ...over,
});

// Valores esperados calculados manualmente a partir das faixas oficiais.
describe('INSS 2026 progressivo', () => {
  it('primeira faixa (salário mínimo)', () => expect(calcInss('1621.00', inss)).toBe('121.58'));
  it('limite exato da 2ª faixa', () => expect(calcInss('2902.84', inss)).toBe('236.94'));
  it('limite exato da 3ª faixa', () => expect(calcInss('4354.27', inss)).toBe('411.11'));
  it('teto', () => expect(calcInss('8475.55', inss)).toBe('988.09'));
  it('acima do teto não aumenta', () => expect(calcInss('20000.00', inss)).toBe('988.09'));
  it('R$ 7.000', () => expect(calcInss('7000.00', inss)).toBe('781.51'));
});

describe('IRRF 2026 com redução da Lei 15.270', () => {
  it('até R$ 5.000 o imposto fica zero', () => {
    const r = calcIrrf('5000.00', calcInss('5000.00', inss), 0, irrf);
    expect(r.usedSimplified).toBe(true);
    expect(r.taxBeforeReduction).toBe('312.89');
    expect(r.tax).toBe('0.00');
  });
  it('faixa de transição (R$ 6.000)', () => {
    const i = calcInss('6000.00', inss);
    const r = calcIrrf('6000.00', i, 0, irrf);
    // base = 6000 − 641,51 = 5358,49; × 27,5% − 908,73 = 564,85; redução = 978,62 − 798,87 = 179,75
    expect(i).toBe('641.51');
    expect(r.usedSimplified).toBe(false);
    expect(r.taxBeforeReduction).toBe('564.85');
    expect(r.reduction).toBe('179.75');
    expect(r.tax).toBe('385.10');
  });
  it('acima de R$ 7.350 sem redução', () => {
    const r = calcIrrf('9500.00', '988.09', 0, irrf);
    expect(r.reduction).toBe('0.00');
    expect(r.tax).toBe('1432.05');
  });
  it('dependentes reduzem a base', () => {
    const r = calcIrrf('9500.00', '988.09', 2, irrf);
    expect(r.base).toBe('8132.73');
    expect(r.tax).toBe('1327.77');
  });
});

describe('folha', () => {
  it('FGTS não reduz o líquido', () => {
    const r = calculatePayroll(base());
    expect(r.status).toBe('ok');
    expect(r.fgts).toBe('760.00');
    expect(r.net).toBe('6729.86'); // 9500 − 988,09 − 1432,05 − 350
    expect(r.lines.find((l) => l.code === 'fgts')!.kind).toBe('info');
    const withoutFgts = calculatePayroll(base({ fgtsRate: '0' }));
    expect(withoutFgts.net).toBe(r.net);
  });
  it('sem tabela vigente exige valores do holerite (não reaproveita ano anterior)', () => {
    const r = calculatePayroll(base({ competence: '2027-01', paymentMonth: '2027-02' }));
    expect(r.status).toBe('needs_manual');
    expect(r.net).toBeNull();
    expect(r.warnings.join(' ')).toMatch(/Não há tabela de INSS/);
  });
  it('competência dezembro paga em janeiro: IRRF segue o mês do pagamento', () => {
    const r = calculatePayroll(base({ competence: '2026-12', paymentMonth: '2027-01' }));
    expect(r.inss).toBe('988.09');
    expect(r.irrf).toBeNull();
    expect(r.status).toBe('needs_manual');
    const ok = calculatePayroll(base({ competence: '2026-12', paymentMonth: '2027-01', manualIrrf: '1400.00' }));
    expect(ok.status).toBe('ok');
    expect(ok.irrf).toBe('1400.00');
  });
  it('modo manual usa os valores do holerite', () => {
    const r = calculatePayroll(base({ mode: 'manual', manualInss: '900.00', manualIrrf: '1000.00' }));
    expect(r.net).toBe('7250.00');
    expect(r.tables).toEqual({ inss: null, irrf: null });
  });
  it('renda não-CLT não aplica regras CLT', () => {
    const r = calculatePayroll(base({ kind: 'other', healthPlan: '0' }));
    expect(r.inss).toBe('0.00');
    expect(r.fgts).toBe('0.00');
    expect(r.net).toBe('9500.00');
  });
  it('adicionais entram na base de INSS', () => {
    const r = calculatePayroll(base({ gross: '3000.00', earnings: [{ description: 'Hora extra', amount: '500.00' }], healthPlan: '0' }));
    expect(r.totalEarnings).toBe('3500.00');
    expect(r.inss).toBe(calcInss('3500.00', inss));
  });
});
