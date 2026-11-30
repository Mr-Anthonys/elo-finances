import Decimal from 'decimal.js';
import { addMonths, clampDay, monthOf, type ISODate, type YearMonth } from '../dates/index.js';
import { money } from '../money/index.js';

/**
 * Regras de fatura do cartão. A MESMA regra existe em SQL
 * (`app.card_invoice_dates` / `app.card_first_invoice`); um teste de
 * integração garante que as duas implementações concordam.
 *
 * - A fatura é identificada pelo MÊS DO VENCIMENTO (ex.: "fatura de dezembro").
 * - Vencimento = dia de vencimento no mês da fatura (ajustado a meses curtos).
 * - Fechamento = dia de fechamento no mesmo mês, se vier antes do vencimento;
 *   senão, no mês anterior.
 * - Compra entra na fatura cujo fechamento é DEPOIS da data da compra.
 *   Comprar no próprio dia do fechamento já cai na fatura seguinte
 *   ("melhor dia de compra").
 * - Parcela k entra na fatura (primeira + k − 1).
 */

export interface InvoiceDates { month: YearMonth; closing: ISODate; due: ISODate }

export function invoiceDates(month: YearMonth, closingDay: number, dueDay: number): InvoiceDates {
  const due = clampDay(month, dueDay);
  const closingMonth = dueDay > closingDay ? month : addMonths(month, -1);
  return { month, closing: clampDay(closingMonth, closingDay), due };
}

export function firstInvoice(purchaseDate: ISODate, closingDay: number, dueDay: number): InvoiceDates {
  let m = addMonths(monthOf(purchaseDate), -1);
  for (let i = 0; i < 4; i++, m = addMonths(m, 1)) {
    const d = invoiceDates(m, closingDay, dueDay);
    if (purchaseDate < d.closing) return d;
  }
  return invoiceDates(m, closingDay, dueDay);
}

/** Divide em parcelas de centavos inteiros; a diferença do arredondamento vai na 1ª. */
export function splitInstallments(total: Decimal.Value, count: number): string[] {
  const cents = new Decimal(total).times(100).toDecimalPlaces(0);
  const base = cents.dividedToIntegerBy(count);
  const first = cents.minus(base.times(count - 1));
  return Array.from({ length: count }, (_, i) => money((i === 0 ? first : base).dividedBy(100)));
}

export interface InstallmentPlan { number: number; amount: string; invoice: InvoiceDates }

export function installmentPlan(purchaseDate: ISODate, total: Decimal.Value, count: number, closingDay: number, dueDay: number): InstallmentPlan[] {
  const first = firstInvoice(purchaseDate, closingDay, dueDay);
  return splitInstallments(total, count).map((amount, i) => ({
    number: i + 1,
    amount,
    invoice: invoiceDates(addMonths(first.month, i), closingDay, dueDay),
  }));
}

export type InvoiceStatus = 'aberta' | 'fechada' | 'vencida' | 'paga' | 'parcial' | 'sem_lancamentos';

export function invoiceStatus(d: InvoiceDates, total: Decimal.Value, paid: Decimal.Value, today: ISODate): InvoiceStatus {
  const t = new Decimal(total);
  const p = new Decimal(paid);
  if (t.lessThanOrEqualTo(0)) return 'sem_lancamentos';
  if (p.greaterThanOrEqualTo(t)) return 'paga';
  if (today > d.due) return p.greaterThan(0) ? 'parcial' : 'vencida';
  if (today >= d.closing) return p.greaterThan(0) ? 'parcial' : 'fechada';
  return 'aberta';
}
