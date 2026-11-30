import Decimal from 'decimal.js';
import { money, D } from '../money/index.js';
import type { YearMonth } from '../dates/index.js';
import { findInssTable, findIrrfTable, type InssTable, type IrrfTable } from './tables.js';

export * from './tables.js';

export type IncomeKind = 'clt' | 'other';
export type CalcMode = 'auto' | 'manual';

export interface PayrollInput {
  kind: IncomeKind;
  competence: YearMonth;
  /** Mês previsto do pagamento (define a tabela de IRRF). */
  paymentMonth: YearMonth;
  gross: string;
  earnings: Array<{ description: string; amount: string }>;
  healthPlan: string;
  transportVoucher: string;
  otherDeductions: Array<{ description: string; amount: string }>;
  dependents: number;
  fgtsRate: string; // "0.08" regra geral, "0.02" aprendiz, "0" sem FGTS
  mode: CalcMode;
  /** Valores do holerite. Obrigatórios em modo manual ou sem tabela. */
  manualInss?: string | null;
  manualIrrf?: string | null;
}

export type LineKind = 'earning' | 'deduction' | 'info';
export interface PayrollLine {
  code: string;
  label: string;
  kind: LineKind;
  amount: string;
  source: 'input' | 'calc' | 'manual';
}

export interface PayrollResult {
  status: 'ok' | 'needs_manual';
  totalEarnings: string;
  inss: string | null;
  irrf: string | null;
  totalDeductions: string | null;
  net: string | null;
  fgts: string;
  lines: PayrollLine[];
  warnings: string[];
  tables: { inss: InssTable['id'] | null; irrf: IrrfTable['id'] | null };
  params: Record<string, unknown>;
}

/** INSS progressivo por faixas, limitado ao teto. */
export function calcInss(remuneration: Decimal.Value, table: InssTable): string {
  let prev = D(0);
  let total = D(0);
  const base = Decimal.min(D(remuneration), D(table.ceiling));
  for (const b of table.brackets) {
    const cap = D(b.upTo ?? table.ceiling);
    if (base.lessThanOrEqualTo(prev)) break;
    const slice = Decimal.min(base, cap).minus(prev);
    total = total.plus(slice.times(b.rate));
    prev = cap;
  }
  return money(total);
}

export interface IrrfBreakdown {
  base: string;
  usedSimplified: boolean;
  legalDeductions: string;
  taxBeforeReduction: string;
  reduction: string;
  tax: string;
}

/** IRRF mensal: base = rendimentos − max(deduções legais, desconto simplificado). */
export function calcIrrf(taxableIncome: Decimal.Value, inss: Decimal.Value, dependents: number, table: IrrfTable): IrrfBreakdown {
  const income = D(taxableIncome);
  const legal = D(inss).plus(D(table.dependentDeduction).times(Math.max(0, Math.trunc(dependents))));
  const simplified = D(table.simplifiedDiscount);
  const usedSimplified = simplified.greaterThan(legal);
  const base = Decimal.max(0, income.minus(usedSimplified ? simplified : legal));
  const bracket = table.brackets.find((b) => b.upTo === null || base.lessThanOrEqualTo(b.upTo))!;
  const before = Decimal.max(0, D(money(base.times(bracket.rate))).minus(bracket.deduction ?? 0));
  let reduction = D(0);
  const r = table.reduction;
  if (r) {
    if (income.lessThanOrEqualTo(r.fullUpTo)) reduction = Decimal.min(D(r.fullMax), before);
    else if (income.lessThanOrEqualTo(r.partialUpTo)) reduction = Decimal.min(Decimal.max(0, D(r.constant).minus(income.times(r.factor))), before);
  }
  reduction = D(money(reduction));
  return {
    base: money(base),
    usedSimplified,
    legalDeductions: money(legal),
    taxBeforeReduction: money(before),
    reduction: money(reduction),
    tax: money(before.minus(reduction)),
  };
}

/**
 * Calcula a folha. Não inventa nada: sem tabela vigente (ou vínculo não-CLT),
 * INSS/IRRF precisam vir do holerite (modo manual).
 * FGTS é informativo — nunca entra nos descontos nem no líquido.
 */
export function calculatePayroll(input: PayrollInput): PayrollResult {
  const warnings: string[] = [];
  const lines: PayrollLine[] = [];
  const gross = D(input.gross);
  lines.push({ code: 'gross', label: 'Salário bruto', kind: 'earning', amount: money(gross), source: 'input' });
  let totalEarnings = gross;
  input.earnings.forEach((e, i) => {
    lines.push({ code: `earning_${i}`, label: e.description, kind: 'earning', amount: money(e.amount), source: 'input' });
    totalEarnings = totalEarnings.plus(e.amount);
  });

  const isClt = input.kind === 'clt';
  const inssTable = isClt ? findInssTable(input.competence) : null;
  const irrfTable = isClt ? findIrrfTable(input.paymentMonth) : null;
  const params: Record<string, unknown> = { kind: input.kind, mode: input.mode, dependents: input.dependents, fgtsRate: input.fgtsRate };

  let inss: string | null = null;
  let irrf: string | null = null;
  const hasManualInss = input.manualInss !== undefined && input.manualInss !== null && input.manualInss !== '';
  const hasManualIrrf = input.manualIrrf !== undefined && input.manualIrrf !== null && input.manualIrrf !== '';

  if (input.mode === 'manual' || !isClt) {
    inss = hasManualInss ? money(input.manualInss!) : isClt ? null : '0.00';
    irrf = hasManualIrrf ? money(input.manualIrrf!) : isClt ? null : '0.00';
    if (!isClt) warnings.push('Renda não-CLT: nenhuma regra de INSS/IRRF/FGTS foi aplicada automaticamente. Informe os descontos efetivos.');
  } else {
    if (inssTable) {
      inss = calcInss(totalEarnings, inssTable);
      params.inss = { table: inssTable.id, source: inssTable.source };
    } else if (hasManualInss) {
      inss = money(input.manualInss!);
      warnings.push(`Não há tabela de INSS validada para a competência ${input.competence}. Usamos o valor informado do holerite.`);
    } else {
      warnings.push(`Não há tabela de INSS validada para a competência ${input.competence}. Informe o valor do holerite.`);
    }
    if (inss !== null && irrfTable) {
      const b = calcIrrf(totalEarnings, inss, input.dependents, irrfTable);
      irrf = b.tax;
      params.irrf = { table: irrfTable.id, source: irrfTable.source, breakdown: b };
    } else if (hasManualIrrf) {
      irrf = money(input.manualIrrf!);
      if (!irrfTable) warnings.push(`Não há tabela de IRRF validada para pagamento em ${input.paymentMonth}. Usamos o valor informado do holerite.`);
    } else if (!irrfTable) {
      warnings.push(`Não há tabela de IRRF validada para pagamento em ${input.paymentMonth}. Informe o valor do holerite.`);
    }
  }

  if (inss !== null) lines.push({ code: 'inss', label: 'INSS', kind: 'deduction', amount: inss, source: input.mode === 'manual' || !inssTable ? 'manual' : 'calc' });
  if (irrf !== null) lines.push({ code: 'irrf', label: 'IRRF', kind: 'deduction', amount: irrf, source: input.mode === 'manual' || !irrfTable ? 'manual' : 'calc' });
  lines.push({ code: 'health', label: 'Convênio médico', kind: 'deduction', amount: money(input.healthPlan || 0), source: 'input' });
  lines.push({ code: 'transport', label: 'Vale-transporte', kind: 'deduction', amount: money(input.transportVoucher || 0), source: 'input' });
  input.otherDeductions.forEach((o, i) =>
    lines.push({ code: `other_${i}`, label: o.description || 'Outro desconto', kind: 'deduction', amount: money(o.amount), source: 'input' }),
  );

  const fgts = isClt ? money(totalEarnings.times(input.fgtsRate || 0)) : '0.00';
  lines.push({ code: 'fgts', label: 'FGTS (depósito do empregador)', kind: 'info', amount: fgts, source: 'calc' });

  const ready = inss !== null && irrf !== null;
  const totalDeductions = ready
    ? money(lines.filter((l) => l.kind === 'deduction').reduce((acc, l) => acc.plus(l.amount), D(0)))
    : null;
  const net = ready ? money(totalEarnings.minus(totalDeductions!)) : null;
  if (net !== null && D(net).lessThan(0)) warnings.push('Os descontos superam os proventos. Confira os valores.');

  return {
    status: ready ? 'ok' : 'needs_manual',
    totalEarnings: money(totalEarnings),
    inss,
    irrf,
    totalDeductions,
    net,
    fgts,
    lines,
    warnings,
    tables: { inss: input.mode === 'auto' && inssTable ? inssTable.id : null, irrf: input.mode === 'auto' && irrfTable ? irrfTable.id : null },
    params,
  };
}
