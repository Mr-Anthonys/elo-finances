import { z } from 'zod';
import Decimal from 'decimal.js';
import { isISODate, isYearMonth } from '../dates/index.js';
import { MONEY_MAX } from '../money/index.js';

const msg = {
  money: 'Informe um valor válido, com até 2 casas decimais.',
  positive: 'Informe um valor maior que zero.',
  date: 'Informe uma data válida.',
  month: 'Informe um mês válido.',
  person: 'Escolha quem está incluindo.',
};

/** Valor monetário como string decimal ("1234.56"). */
export const moneyString = z
  .string({ error: msg.money })
  .trim()
  .regex(/^-?\d{1,9}(\.\d{1,2})?$/, msg.money)
  .refine((v) => new Decimal(v).abs().lessThanOrEqualTo(MONEY_MAX), 'Valor acima do limite permitido.')
  .transform((v) => new Decimal(v).toFixed(2));

export const moneyPositive = moneyString.refine((v) => new Decimal(v).greaterThan(0), msg.positive);
export const moneyNonNegative = moneyString.refine((v) => new Decimal(v).greaterThanOrEqualTo(0), 'O valor não pode ser negativo.');

export const isoDate = z.string({ error: msg.date }).refine(isISODate, msg.date);
export const yearMonth = z.string({ error: msg.month }).refine(isYearMonth, msg.month);
export const uuid = z.uuid({ error: 'Identificador inválido.' });
/** Quem está incluindo: obrigatório em toda criação/alteração financeira. */
export const personRef = z.uuid({ error: msg.person });
const text = (max: number, label = 'Campo') => z.string().trim().min(1, `${label} é obrigatório.`).max(max, `${label}: no máximo ${max} caracteres.`);
const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const UF = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] as const;

export const SCOPES = ['shared', 'personal'] as const;
export const EVENT_KINDS = ['opening_balance', 'income', 'expense', 'transfer', 'contribution', 'redemption', 'valuation'] as const;
export const CASH_TYPES = ['checking', 'savings', 'wallet', 'other_cash'] as const;
export const INVESTMENT_TYPES = ['tesouro_selic', 'cdb', 'tesouro_ipca', 'lci_lca', 'tesouro_prefixado', 'fundo', 'acoes', 'other_investment'] as const;
export const GOAL_KINDS = ['emergency', 'home', 'car', 'travel', 'debt', 'custom'] as const;
export const RISK_LEVELS = ['conservative', 'moderate', 'bold'] as const;

// ---------- Casal ----------
export const onboardingSchema = z.object({
  coupleName: optText(60),
  person1: text(24, 'Nome da pessoa 1'),
  person2: text(24, 'Nome da pessoa 2'),
  city: text(80, 'Cidade'),
  state: z.enum(UF, { error: 'Escolha a UF.' }),
  accountName: text(60, 'Nome da conta').default('Conta do casal'),
  openingBalance: moneyString,
  startDate: isoDate,
}).refine((v) => v.person1.toLocaleLowerCase('pt-BR') !== v.person2.toLocaleLowerCase('pt-BR'), {
  path: ['person2'],
  message: 'Escolha dois nomes diferentes para identificar os lançamentos.',
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const preferencesSchema = z.object({
  animations: z.boolean().optional(),
  hideValues: z.boolean().optional(),
  theme: z.enum(["dark", "light"]).optional(),
  riskTolerance: z.enum(RISK_LEVELS).nullable().optional(),
  emergencyMonths: z.number().int().min(1).max(24).nullable().optional(),
  essentialCategoryIds: z.array(uuid).max(50).optional(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const householdUpdateSchema = z.object({
  name: optText(60),
  city: text(80, 'Cidade').optional(),
  state: z.enum(UF).optional(),
  people: z.array(z.object({ id: uuid, name: text(24, 'Nome') })).length(2).optional(),
  preferences: preferencesSchema.optional(),
}).refine((v) => !v.people || v.people[0]!.name.toLocaleLowerCase('pt-BR') !== v.people[1]!.name.toLocaleLowerCase('pt-BR'), {
  path: ['people'],
  message: 'Escolha dois nomes diferentes.',
});

export const holidaySchema = z.object({
  date: isoDate,
  name: text(80, 'Nome do feriado'),
  scope: z.enum(['state', 'municipal', 'other']),
});

export const categorySchema = z.object({
  name: text(40, 'Nome'),
  kind: z.enum(['income', 'expense']),
  icon: z.string().max(30).default('coin'),
  essential: z.boolean().default(false),
});

// ---------- Contas ----------
export const accountCreateSchema = z.object({
  name: text(60, 'Nome'),
  kind: z.enum(['cash', 'investment']),
  subtype: z.enum([...CASH_TYPES, ...INVESTMENT_TYPES]),
  institution: optText(80),
  indexer: optText(40),
  liquidity: optText(40),
  maturityDate: isoDate.optional().nullable(),
  openingBalance: moneyNonNegative.default('0.00'),
  openingDate: isoDate,
  createdByPersonId: personRef,
}).refine((v) => (v.kind === 'cash' ? (CASH_TYPES as readonly string[]).includes(v.subtype) : (INVESTMENT_TYPES as readonly string[]).includes(v.subtype)), {
  path: ['subtype'],
  message: 'Tipo incompatível com a conta.',
});

export const accountUpdateSchema = z.object({
  name: text(60, 'Nome').optional(),
  institution: optText(80),
  indexer: optText(40),
  liquidity: optText(40),
  maturityDate: isoDate.optional().nullable(),
  archived: z.boolean().optional(),
});

export const valuationSchema = z.object({
  marketValue: moneyNonNegative,
  date: isoDate,
  note: optText(140),
  createdByPersonId: personRef,
});

// ---------- Lançamentos ----------
export const incomeExpenseSchema = z.object({
  kind: z.enum(['income', 'expense']),
  description: text(80, 'Descrição'),
  amount: moneyPositive,
  date: isoDate,
  competence: yearMonth.optional().nullable(),
  categoryId: uuid.optional().nullable(),
  accountId: uuid,
  scope: z.enum(SCOPES).default('shared'),
  beneficiaryPersonId: uuid.optional().nullable(),
  createdByPersonId: personRef,
});

export const transferSchema = z.object({
  kind: z.literal('transfer'),
  description: text(80, 'Descrição'),
  amount: moneyPositive,
  date: isoDate,
  fromAccountId: uuid,
  toAccountId: uuid,
  createdByPersonId: personRef,
}).refine((v) => v.fromAccountId !== v.toAccountId, { path: ['toAccountId'], message: 'Escolha contas diferentes.' });

export const transactionCreateSchema = z.discriminatedUnion('kind', [
  incomeExpenseSchema.extend({ kind: z.literal('income') }),
  incomeExpenseSchema.extend({ kind: z.literal('expense') }),
  transferSchema,
]);
export type TransactionCreate = z.infer<typeof transactionCreateSchema>;

export const transactionUpdateSchema = z.object({
  createdByPersonId: personRef,
  description: text(80, 'Descrição').optional(),
  categoryId: uuid.optional().nullable(),
  scope: z.enum(SCOPES).optional(),
  beneficiaryPersonId: uuid.optional().nullable(),
  amount: moneyPositive.optional(),
  date: isoDate.optional(),
  accountId: uuid.optional(),
  competence: yearMonth.optional().nullable(),
});

export const reverseSchema = z.object({
  createdByPersonId: personRef,
  reason: text(140, 'Motivo'),
});

export const transactionQuerySchema = z.object({
  month: yearMonth.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  kind: z.enum(['all', 'income', 'expense', 'transfer', 'contribution', 'redemption', 'valuation', 'opening_balance']).default('all'),
  person: uuid.optional(),
  accountId: uuid.optional(),
  categoryId: uuid.optional(),
  search: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'reversed', 'all']).default('active'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type TransactionQuery = z.infer<typeof transactionQuerySchema>;

// ---------- Contas fixas ----------
export const billRuleSchema = z.object({
  description: text(60, 'Nome da conta'),
  categoryId: uuid.optional().nullable(),
  expectedAmount: moneyPositive,
  dueDay: z.coerce.number().int().min(1, 'Dia entre 1 e 31.').max(31, 'Dia entre 1 e 31.'),
  responsiblePersonId: uuid,
  preferredAccountId: uuid.optional().nullable(),
  startMonth: yearMonth,
  endMonth: yearMonth.optional().nullable(),
  createdByPersonId: personRef,
}).refine((v) => !v.endMonth || v.endMonth >= v.startMonth, { path: ['endMonth'], message: 'O término deve ser depois do início.' });

export const billRuleUpdateSchema = z.object({
  description: text(60, 'Nome da conta').optional(),
  categoryId: uuid.optional().nullable(),
  expectedAmount: moneyPositive.optional(),
  dueDay: z.coerce.number().int().min(1).max(31).optional(),
  responsiblePersonId: uuid.optional(),
  preferredAccountId: uuid.optional().nullable(),
  endMonth: yearMonth.optional().nullable(),
  paused: z.boolean().optional(),
  /** A alteração vale para ocorrências ainda não pagas a partir deste mês. */
  applyFrom: yearMonth,
  createdByPersonId: personRef,
});

export const occurrenceUpdateSchema = z.object({
  expectedAmount: moneyPositive.optional(),
  dueDate: isoDate.optional(),
  cancel: z.boolean().optional(),
  createdByPersonId: personRef,
});

export const payOccurrenceSchema = z.object({
  date: isoDate,
  amount: moneyPositive,
  accountId: uuid,
  createdByPersonId: personRef,
});

// ---------- Salários ----------
const lineItem = z.object({ description: text(60, 'Descrição'), amount: moneyNonNegative });

export const salaryContractSchema = z.object({
  personId: uuid,
  kind: z.enum(['clt', 'other']),
  label: optText(60),
  gross: moneyNonNegative,
  earnings: z.array(lineItem).max(10).default([]),
  healthPlan: moneyNonNegative.default('0.00'),
  transportVoucher: moneyNonNegative.default('0.00'),
  otherDeductions: z.array(lineItem).max(10).default([]),
  dependents: z.coerce.number().int().min(0).max(20).default(0),
  fgtsRate: z.enum(['0.08', '0.02', '0']).default('0.08'),
  payRule: z.enum(['fifth_business_day', 'fixed_day']).default('fifth_business_day'),
  payDay: z.coerce.number().int().min(1).max(31).optional().nullable(),
  mode: z.enum(['auto', 'manual']).default('auto'),
  accountId: uuid.optional().nullable(),
  createdByPersonId: personRef,
}).refine((v) => v.payRule !== 'fixed_day' || !!v.payDay, { path: ['payDay'], message: 'Informe o dia do pagamento.' });

export const payrollPreviewSchema = z.object({
  personId: uuid,
  competence: yearMonth,
  overrides: z.object({
    gross: moneyNonNegative.optional(),
    earnings: z.array(lineItem).max(10).optional(),
    healthPlan: moneyNonNegative.optional(),
    transportVoucher: moneyNonNegative.optional(),
    otherDeductions: z.array(lineItem).max(10).optional(),
    dependents: z.coerce.number().int().min(0).max(20).optional(),
    mode: z.enum(['auto', 'manual']).optional(),
    manualInss: moneyNonNegative.optional().nullable(),
    manualIrrf: moneyNonNegative.optional().nullable(),
  }).default({}),
  expectedPayDate: isoDate.optional().nullable(),
  payDateReason: optText(140),
  adjustmentReason: optText(140),
});

export const payrollSaveSchema = payrollPreviewSchema.and(z.object({ createdByPersonId: personRef })).refine(
  (v) => !v.expectedPayDate || !!v.payDateReason,
  { path: ['payDateReason'], message: 'Explique o ajuste da data prevista.' },
);

export const payrollReceiveSchema = z.object({
  date: isoDate,
  amount: moneyPositive,
  accountId: uuid,
  createdByPersonId: personRef,
});

// ---------- Metas ----------
export const goalSchema = z.object({
  name: text(40, 'Nome do plano'),
  kind: z.enum(GOAL_KINDS),
  targetAmount: moneyPositive,
  targetDate: isoDate,
  priority: z.coerce.number().int().min(1).max(5).default(3),
  reason: optText(140),
  debtBalance: moneyNonNegative.optional().nullable(),
  debtRate: z.string().regex(/^\d{1,3}(\.\d{1,4})?$/, 'Taxa inválida.').optional().nullable(),
  debtRateUnit: z.enum(['monthly', 'yearly']).optional().nullable(),
  debtTermMonths: z.coerce.number().int().min(1).max(600).optional().nullable(),
});

export const goalUpdateSchema = goalSchema.partial().extend({
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

export const goalAllocateSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('new_money'),
    amount: moneyPositive,
    date: isoDate,
    fromAccountId: uuid,
    toAccountId: uuid,
    createdByPersonId: personRef,
  }),
  z.object({
    mode: z.literal('existing'),
    amount: moneyPositive,
    date: isoDate,
    accountId: uuid,
    createdByPersonId: personRef,
  }),
  z.object({
    mode: z.literal('release'),
    amount: moneyPositive,
    date: isoDate,
    accountId: uuid,
    createdByPersonId: personRef,
  }),
]);
export type GoalAllocate = z.infer<typeof goalAllocateSchema>;

// ---------- Erros ----------
export interface ApiErrorBody {
  error: { code: string; message: string; correlationId: string; fields?: Record<string, string> };
}

// ---------- Cartões de crédito ----------
export const creditCardSchema = z.object({
  name: text(60, 'Nome do cartão'),
  institution: optText(80),
  brand: optText(30),
  closingDay: z.coerce.number().int().min(1, 'Dia entre 1 e 31.').max(31, 'Dia entre 1 e 31.'),
  dueDay: z.coerce.number().int().min(1, 'Dia entre 1 e 31.').max(31, 'Dia entre 1 e 31.'),
  creditLimit: moneyNonNegative.optional().nullable(),
  createdByPersonId: personRef,
}).refine((v) => v.closingDay !== v.dueDay, { path: ['dueDay'], message: 'Fechamento e vencimento precisam ser em dias diferentes.' });

export const cardPurchaseSchema = z.object({
  cardAccountId: uuid,
  description: text(80, 'Descrição'),
  totalAmount: moneyPositive,
  installments: z.coerce.number().int().min(1, 'Mínimo 1 parcela.').max(48, 'No máximo 48 parcelas.'),
  purchaseDate: isoDate,
  categoryId: uuid.optional().nullable(),
  scope: z.enum(SCOPES).default('shared'),
  createdByPersonId: personRef,
});

export const payInvoiceSchema = z.object({
  invoiceMonth: yearMonth,
  amount: moneyPositive,
  date: isoDate,
  fromAccountId: uuid,
  createdByPersonId: personRef,
});

/** Excluir conta fixa: só este mês ou este mês em diante (histórico pago é preservado). */
export const deleteBillSchema = z.object({
  scope: z.enum(['this', 'future'], { error: 'Escolha o que excluir.' }),
  createdByPersonId: personRef,
});

/** Antecipar as últimas N parcelas para a fatura atual (valor menor = desconto do banco). */
export const anticipateSchema = z.object({
  count: z.coerce.number().int().min(1, 'Escolha quantas parcelas antecipar.').max(48),
  amount: moneyPositive.optional().nullable(),
  createdByPersonId: personRef,
});
