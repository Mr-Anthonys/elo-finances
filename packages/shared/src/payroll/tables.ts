import type { YearMonth } from '../dates/index.js';

/**
 * Tabelas de cálculo versionadas. NUNCA reutilize uma tabela fora da vigência:
 * sem tabela válida, o cálculo automático é recusado e o casal informa os
 * valores do holerite.
 *
 * Para incluir um novo ano: acrescente um item com vigência, fonte oficial e
 * data de conferência, e crie testes de borda em `test/payroll.test.ts`.
 */

export interface TableSource {
  title: string;
  url: string;
  /** Data em que os valores foram conferidos pela equipe. */
  verifiedAt: string;
  notes?: string;
}

export interface Bracket {
  /** Limite superior da faixa (inclusivo). `null` = sem limite. */
  upTo: string | null;
  rate: string;
  /** Parcela a deduzir (IRRF). */
  deduction?: string;
}

export interface InssTable {
  id: string;
  validFrom: YearMonth;
  validTo: YearMonth;
  brackets: Bracket[]; // progressivo, última faixa termina no teto
  ceiling: string;
  source: TableSource;
}

export interface IrrfTable {
  id: string;
  validFrom: YearMonth;
  validTo: YearMonth;
  brackets: Bracket[];
  dependentDeduction: string;
  simplifiedDiscount: string;
  /** Redução mensal da Lei 15.270/2025 (a partir de 01/2026). */
  reduction?: { fullUpTo: string; fullMax: string; partialUpTo: string; constant: string; factor: string };
  source: TableSource;
}

export const INSS_TABLES: InssTable[] = [
  {
    id: 'inss-2026',
    validFrom: '2026-01',
    validTo: '2026-12',
    brackets: [
      { upTo: '1621.00', rate: '0.075' },
      { upTo: '2902.84', rate: '0.09' },
      { upTo: '4354.27', rate: '0.12' },
      { upTo: '8475.55', rate: '0.14' },
    ],
    ceiling: '8475.55',
    source: {
      title: 'Portaria Interministerial MPS/MF nº 13, de 09/01/2026 (DOU de 12/01/2026) — empregado, doméstico e avulso',
      url: 'https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal',
      verifiedAt: '2026-11-26',
      notes: 'Faixas = faixas de 2025 × 1,039 (reajuste 3,9%); 1ª faixa = salário mínimo de R$ 1.621,00 (Decreto 12.797/2025).',
    },
  },
];

export const IRRF_TABLES: IrrfTable[] = [
  {
    id: 'irrf-2026',
    validFrom: '2026-01',
    validTo: '2026-12',
    brackets: [
      { upTo: '2428.80', rate: '0', deduction: '0' },
      { upTo: '2826.65', rate: '0.075', deduction: '182.16' },
      { upTo: '3751.05', rate: '0.15', deduction: '394.16' },
      { upTo: '4664.68', rate: '0.225', deduction: '675.49' },
      { upTo: null, rate: '0.275', deduction: '908.73' },
    ],
    dependentDeduction: '189.59',
    simplifiedDiscount: '607.20',
    reduction: { fullUpTo: '5000.00', fullMax: '312.89', partialUpTo: '7350.00', constant: '978.62', factor: '0.133145' },
    source: {
      title: 'Lei 15.191/2025 (tabela progressiva mensal) e Lei 15.270/2025 (redução mensal a partir de 01/2026)',
      url: 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026',
      verifiedAt: '2026-11-26',
      notes:
        'Parcelas a deduzir conferidas por continuidade entre faixas. Redução: até R$ 5.000,00 de rendimentos tributáveis, até R$ 312,89 (limitada ao imposto); de R$ 5.000,01 a R$ 7.350,00, R$ 978,62 − 0,133145 × rendimentos.',
    },
  },
];

const inRange = (ym: YearMonth, t: { validFrom: YearMonth; validTo: YearMonth }) => ym >= t.validFrom && ym <= t.validTo;

export const findInssTable = (competence: YearMonth) => INSS_TABLES.find((t) => inRange(competence, t)) ?? null;
/** IRRF sobre salários segue o regime de caixa: usa o mês do PAGAMENTO. */
export const findIrrfTable = (paymentMonth: YearMonth) => IRRF_TABLES.find((t) => inRange(paymentMonth, t)) ?? null;
