import type { Money } from '../money/index.js';
import type { ISODate, YearMonth } from '../dates/index.js';

export interface Person { id: string; name: string; position: 1 | 2 }

export interface HouseholdDTO {
  id: string;
  name: string | null;
  city: string;
  state: string;
  timezone: string;
  currency: 'BRL';
  startDate: ISODate;
  preferences: {
    animations?: boolean;
    hideValues?: boolean;
    theme?: "dark" | "light";
    riskTolerance?: 'conservative' | 'moderate' | 'bold' | null;
    emergencyMonths?: number | null;
    essentialCategoryIds?: string[];
  };
  people: Person[];
  isDemo: boolean;
}

export interface MeDTO {
  userId: string;
  email: string | null;
  household: HouseholdDTO | null;
  today: ISODate;
}

export interface CategoryDTO { id: string; name: string; kind: 'income' | 'expense'; icon: string; essential: boolean; archived: boolean }

export interface AccountDTO {
  id: string;
  name: string;
  kind: 'cash' | 'investment' | 'credit_card';
  subtype: string;
  institution: string | null;
  indexer: string | null;
  liquidity: string | null;
  maturityDate: ISODate | null;
  archived: boolean;
  balance: Money;
  /** Investimentos: aportes líquidos (aportes + saldo inicial − resgates). */
  netContributed: Money;
  /** Investimentos: soma das alocações em metas. */
  allocated: Money;
  lastValuationDate: ISODate | null;
  lastValuationSource: string | null;
  /** Cartões: dia de fechamento, dia de vencimento, limite e bandeira. */
  closingDay: number | null;
  dueDay: number | null;
  creditLimit: Money | null;
  brand: string | null;
}

export interface TransactionDTO {
  id: string;
  kind: 'opening_balance' | 'income' | 'expense' | 'transfer' | 'contribution' | 'redemption' | 'valuation' | 'reversal' | 'card_payment';
  description: string;
  amount: Money;
  date: ISODate;
  competence: YearMonth | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  scope: 'shared' | 'personal';
  createdByPersonId: string;
  beneficiaryPersonId: string | null;
  accountId: string | null;
  accountName: string | null;
  counterAccountId: string | null;
  counterAccountName: string | null;
  status: 'confirmed' | 'reversed';
  reversalReason: string | null;
  billOccurrenceId: string | null;
  payrollId: string | null;
  goalId: string | null;
  createdAt: string;
  cardPurchaseId: string | null;
  installmentNumber: number | null;
  installmentCount: number | null;
  invoiceMonth: YearMonth | null;
  accountKind: string | null;
}

export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

export interface DailyPoint { date: ISODate; income: Money; expense: Money; incomeCum: Money; expenseCum: Money }

export interface BillOccurrenceDTO {
  id: string;
  ruleId: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  competence: YearMonth;
  dueDate: ISODate;
  expectedAmount: Money;
  paidAmount: Money | null;
  paidDate: ISODate | null;
  status: 'pending' | 'paid' | 'canceled';
  /** Situação calculada com o "hoje" do casal. */
  displayStatus: 'previsto' | 'a_vencer' | 'vence_hoje' | 'vencido' | 'pago' | 'cancelado';
  responsiblePersonId: string;
  preferredAccountId: string | null;
  paymentEventId: string | null;
}

export interface BillRuleDTO {
  id: string;
  description: string;
  categoryId: string | null;
  expectedAmount: Money;
  dueDay: number;
  responsiblePersonId: string;
  preferredAccountId: string | null;
  startMonth: YearMonth;
  endMonth: YearMonth | null;
  paused: boolean;
}

export interface DashboardDTO {
  month: YearMonth;
  today: ISODate;
  person: string | null;
  /** Saldo disponível TOTAL do casal hoje (não é afetado pelo filtro de pessoa). */
  availableNow: Money;
  /** Saldo disponível no fechamento do mês (se mês passado) ou previsto. */
  closingBalance: Money;
  closingKind: 'closed' | 'current' | 'future';
  income: Money;
  expense: Money;
  incomeCount: number;
  expenseCount: number;
  contributions: Money;
  previous: { income: Money; expense: Money; hasData: boolean };
  daily: DailyPoint[];
  recent: TransactionDTO[];
  upcoming: BillOccurrenceDTO[];
  upcomingTotal: Money;
  goals: GoalDTO[];
  hasAnyData: boolean;
}

export interface GoalDTO {
  id: string;
  name: string;
  kind: 'emergency' | 'home' | 'car' | 'travel' | 'debt' | 'custom';
  targetAmount: Money;
  targetDate: ISODate;
  priority: number;
  reason: string | null;
  status: 'active' | 'completed' | 'archived';
  allocated: Money;
  /** Parte da alocação sem cobertura (valor de mercado caiu abaixo do alocado). */
  shortfall: Money;
  remaining: Money;
  percent: number;
  monthsLeft: number;
  suggestedMonthly: Money;
  allocations: Array<{ accountId: string; accountName: string; amount: Money }>;
  debtBalance: Money | null;
  debtRate: string | null;
  debtRateUnit: 'monthly' | 'yearly' | null;
  debtTermMonths: number | null;
}

export interface PayrollLineDTO { code: string; label: string; kind: 'earning' | 'deduction' | 'info'; amount: Money; source: string }

export interface SalaryContractDTO {
  id: string;
  personId: string;
  kind: 'clt' | 'other';
  label: string | null;
  gross: Money;
  earnings: Array<{ description: string; amount: Money }>;
  healthPlan: Money;
  transportVoucher: Money;
  otherDeductions: Array<{ description: string; amount: Money }>;
  dependents: number;
  fgtsRate: '0.08' | '0.02' | '0';
  payRule: 'fifth_business_day' | 'fixed_day';
  payDay: number | null;
  mode: 'auto' | 'manual';
  accountId: string | null;
}

export interface PayrollDTO {
  id: string;
  personId: string;
  contractId: string | null;
  competence: YearMonth;
  expectedPayDate: ISODate;
  payDateReason: string | null;
  effectivePayDate: ISODate | null;
  status: 'saved' | 'received' | 'canceled';
  totalEarnings: Money;
  inss: Money;
  irrf: Money;
  totalDeductions: Money;
  net: Money;
  fgts: Money;
  lines: PayrollLineDTO[];
  warnings: string[];
  adjustmentReason: string | null;
  receiptEventId: string | null;
  receivedAmount: Money | null;
}

export interface MarketIndicatorDTO {
  code: string;
  name: string;
  unit: string;
  periodicity: string;
  value: string | null;
  referenceDate: ISODate | null;
  fetchedAt: string | null;
  sourceUrl: string;
  lastSync: { status: 'success' | 'failed' | 'partial'; finishedAt: string; message: string | null } | null;
}

export interface InsightDTO {
  id: string;
  tab: 'all' | 'reserve' | 'travel' | 'home' | 'car' | 'debt' | 'budget';
  icon: string;
  tone: '' | 'green' | 'peach';
  label: string;
  title: string;
  body: string;
  why: string;
  dataUsed: Array<{ label: string; value: string; reference?: string }>;
  actions: string[];
  sources: Array<{ title: string; url: string }>;
  priority: number;
}

export interface CardInvoiceDTO {
  cardId: string;
  cardName: string;
  month: YearMonth;
  closing: ISODate;
  due: ISODate;
  total: Money;
  paid: Money;
  remaining: Money;
  items: number;
  status: 'aberta' | 'fechada' | 'vencida' | 'paga' | 'parcial' | 'sem_lancamentos';
}

export interface CardSummaryDTO {
  account: AccountDTO;
  /** Dívida total no cartão (parcelas futuras incluídas, menos pagamentos). */
  debt: Money;
  availableLimit: Money | null;
  limitUsedPercent: number | null;
  current: CardInvoiceDTO | null;
  next: CardInvoiceDTO | null;
  /** Fatura mais antiga com saldo a pagar (pode estar vencida). */
  toPay: CardInvoiceDTO | null;
}

export interface CardPurchaseDTO {
  id: string;
  cardAccountId: string;
  cardName: string;
  description: string;
  totalAmount: Money;
  installments: number;
  purchaseDate: ISODate;
  firstInvoiceMonth: YearMonth;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  scope: 'shared' | 'personal';
  createdByPersonId: string;
  status: 'confirmed' | 'reversed';
}
