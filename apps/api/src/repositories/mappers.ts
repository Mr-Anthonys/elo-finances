import type {
  AccountDTO, BillOccurrenceDTO, BillRuleDTO, GoalDTO, PayrollDTO, SalaryContractDTO, TransactionDTO, HouseholdDTO, CategoryDTO,
} from '@elo/shared/types';
import { money, D, percent } from '@elo/shared/money';
import { monthsUntil } from '@elo/shared/insights';
import Decimal from 'decimal.js';

/* Linhas das views chegam com dinheiro em texto (sem perda de precisão). */
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const TX_COLUMNS =
  'id,kind,description,amount,event_date,competence,category_id,category_name,category_icon,scope,created_by_person_id,beneficiary_person_id,account_id,account_name,counter_account_id,counter_account_name,status,reversal_reason,bill_occurrence_id,payroll_id,goal_id,created_at,card_purchase_id,installment_number,installment_count,invoice_month,account_kind';

export const toTransaction = (r: Row): TransactionDTO => ({
  id: r.id,
  kind: r.kind,
  description: r.description,
  amount: money(r.amount),
  date: r.event_date,
  competence: r.competence ?? null,
  categoryId: r.category_id ?? null,
  categoryName: r.category_name ?? null,
  categoryIcon: r.category_icon ?? null,
  scope: r.scope,
  createdByPersonId: r.created_by_person_id,
  beneficiaryPersonId: r.beneficiary_person_id ?? null,
  accountId: r.account_id ?? null,
  accountName: r.account_name ?? null,
  counterAccountId: r.counter_account_id ?? null,
  counterAccountName: r.counter_account_name ?? null,
  status: r.status,
  reversalReason: r.reversal_reason ?? null,
  billOccurrenceId: r.bill_occurrence_id ?? null,
  payrollId: r.payroll_id ?? null,
  goalId: r.goal_id ?? null,
  createdAt: r.created_at,
  cardPurchaseId: r.card_purchase_id ?? null,
  installmentNumber: r.installment_number ?? null,
  installmentCount: r.installment_count ?? null,
  invoiceMonth: r.invoice_month ?? null,
  accountKind: r.account_kind ?? null,
});

export const toAccount = (r: Row): AccountDTO => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  subtype: r.subtype,
  institution: r.institution ?? null,
  indexer: r.indexer ?? null,
  liquidity: r.liquidity ?? null,
  maturityDate: r.maturity_date ?? null,
  archived: r.archived,
  // Cartão: dívida total (inclui parcelas futuras). Demais: saldo até hoje.
  balance: money(r.kind === 'credit_card' ? r.balance : (r.balance_today ?? r.balance)),
  netContributed: money(r.net_contributed),
  allocated: money(r.allocated),
  lastValuationDate: r.last_valuation_date ?? null,
  lastValuationSource: r.last_valuation_source ?? null,
  closingDay: r.closing_day ?? null,
  dueDay: r.due_day ?? null,
  creditLimit: r.credit_limit ? money(r.credit_limit) : null,
  brand: r.brand ?? null,
});

export const toCategory = (r: Row): CategoryDTO => ({ id: r.id, name: r.name, kind: r.kind, icon: r.icon, essential: r.essential, archived: r.archived });

export const toOccurrence = (r: Row): BillOccurrenceDTO => ({
  id: r.id,
  ruleId: r.rule_id,
  description: r.description,
  categoryId: r.category_id ?? null,
  categoryName: r.category_name ?? null,
  categoryIcon: r.category_icon ?? null,
  competence: r.competence,
  dueDate: r.due_date,
  expectedAmount: money(r.expected_amount),
  paidAmount: r.paid_amount ? money(r.paid_amount) : null,
  paidDate: r.paid_date ?? null,
  status: r.status,
  displayStatus: r.display_status,
  responsiblePersonId: r.responsible_person_id,
  preferredAccountId: r.preferred_account_id ?? null,
  paymentEventId: r.payment_event_id ?? null,
});

export const toRule = (r: Row): BillRuleDTO => ({
  id: r.id,
  description: r.description,
  categoryId: r.category_id ?? null,
  expectedAmount: money(r.expected_amount),
  dueDay: r.due_day,
  responsiblePersonId: r.responsible_person_id,
  preferredAccountId: r.preferred_account_id ?? null,
  startMonth: r.start_month,
  endMonth: r.end_month ?? null,
  paused: r.paused,
});

export function toGoal(r: Row, today: string): GoalDTO {
  const allocated = D(r.allocated);
  const covered = D(r.covered);
  const target = D(r.target_amount);
  const remaining = Decimal.max(0, target.minus(covered));
  const months = monthsUntil(today, r.target_date);
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    targetAmount: money(target),
    targetDate: r.target_date,
    priority: r.priority,
    reason: r.reason ?? null,
    status: r.status,
    allocated: money(allocated),
    shortfall: money(Decimal.max(0, allocated.minus(covered))),
    remaining: money(remaining),
    percent: percent(covered, target),
    monthsLeft: months,
    // Hipótese transparente: retorno zero, valor que falta ÷ meses restantes.
    suggestedMonthly: money(remaining.dividedBy(months)),
    allocations: (r.allocations ?? []).map((a: Row) => ({ accountId: a.accountId, accountName: a.accountName, amount: money(a.amount) })),
    debtBalance: r.debt_balance ? money(r.debt_balance) : null,
    debtRate: r.debt_rate ?? null,
    debtRateUnit: r.debt_rate_unit ?? null,
    debtTermMonths: r.debt_term_months ?? null,
  };
}

export const toContract = (r: Row): SalaryContractDTO => ({
  id: r.id,
  personId: r.person_id,
  kind: r.kind,
  label: r.label ?? null,
  gross: money(r.gross),
  earnings: (r.earnings ?? []).map((e: Row) => ({ description: e.description, amount: money(e.amount) })),
  healthPlan: money(r.health_plan),
  transportVoucher: money(r.transport_voucher),
  otherDeductions: (r.other_deductions ?? []).map((e: Row) => ({ description: e.description, amount: money(e.amount) })),
  dependents: r.dependents,
  fgtsRate: (D(r.fgts_rate).isZero() ? '0' : D(r.fgts_rate).toFixed(2)) as SalaryContractDTO['fgtsRate'],
  payRule: r.pay_rule,
  payDay: r.pay_day ?? null,
  mode: r.mode,
  accountId: r.account_id ?? null,
});

export const toPayroll = (r: Row): PayrollDTO => ({
  id: r.id,
  personId: r.person_id,
  contractId: r.contract_id ?? null,
  competence: r.competence,
  expectedPayDate: r.expected_pay_date,
  payDateReason: r.pay_date_reason ?? null,
  effectivePayDate: r.effective_pay_date ?? null,
  status: r.status,
  totalEarnings: money(r.total_earnings),
  inss: money(r.inss),
  irrf: money(r.irrf),
  totalDeductions: money(r.total_deductions),
  net: money(r.net),
  fgts: money(r.fgts),
  lines: r.lines ?? [],
  warnings: r.warnings ?? [],
  adjustmentReason: r.adjustment_reason ?? null,
  receiptEventId: r.receipt_event_id ?? null,
  receivedAmount: r.received_amount ? money(r.received_amount) : null,
});

export const toHousehold = (h: Row, people: Row[]): HouseholdDTO => ({
  id: h.id,
  name: h.name ?? null,
  city: h.city,
  state: h.state,
  timezone: h.timezone,
  currency: 'BRL',
  startDate: h.start_date,
  preferences: h.preferences ?? {},
  people: people.sort((a, b) => a.position - b.position).map((p) => ({ id: p.id, name: p.name, position: p.position })),
  isDemo: h.is_demo,
});
