import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import Decimal from 'decimal.js';
import { creditCardSchema, cardPurchaseSchema, payInvoiceSchema, reverseSchema, anticipateSchema, yearMonth } from '@elo/shared/schemas';
import { firstInvoice, invoiceStatus } from '@elo/shared/cards';
import { addMonths, monthOf } from '@elo/shared/dates';
import { money, percent } from '@elo/shared/money';
import type { CardInvoiceDTO, CardPurchaseDTO, CardSummaryDTO } from '@elo/shared/types';
import type { AppEnv } from '../lib/env.js';
import { idempotency, parseBody, parseQuery, unwrap, uuidParam } from '../lib/util.js';
import { TX_COLUMNS, toAccount, toTransaction } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';

export const cards = new Hono<AppEnv>();

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Faturas (todas as contas de cartão ou uma) no intervalo de meses, com situação calculada. */
export async function loadInvoices(c: Context<AppEnv>, from: string, to: string, cardId?: string): Promise<CardInvoiceDTO[]> {
  const ctx = await householdCtx(c);
  const rows: Row[] = unwrap(await c.get('db').rpc('card_invoices', { p_from: from, p_to: to, p_card: cardId ?? null }));
  return rows.map((r) => ({
    cardId: r.cardId, cardName: r.cardName, month: r.month, closing: r.closing, due: r.due, items: r.items,
    total: money(r.total), paid: money(r.paid), remaining: money(r.remaining),
    status: invoiceStatus({ month: r.month, closing: r.closing, due: r.due }, r.total, r.paid, ctx.today),
  }));
}

const toPurchase = (r: Row): CardPurchaseDTO => ({
  id: r.id, cardAccountId: r.card_account_id, cardName: r.card_name, description: r.description, totalAmount: money(r.total_amount),
  installments: r.installments, purchaseDate: r.purchase_date, firstInvoiceMonth: r.first_invoice_month, categoryId: r.category_id ?? null,
  categoryName: r.category_name ?? null, categoryIcon: r.category_icon ?? null, scope: r.scope, createdByPersonId: r.created_by_person_id, status: r.status,
});

cards.get('/cards', async (c) => {
  const ctx = await householdCtx(c);
  const accounts = unwrap(await c.get('db').from('v_accounts').select('*').eq('kind', 'credit_card').eq('archived', false).order('created_at')).map(toAccount);
  const month = monthOf(ctx.today);
  const invoices = accounts.length ? await loadInvoices(c, addMonths(month, -6), addMonths(month, 2)) : [];
  const items: CardSummaryDTO[] = accounts.map((a) => {
    const mine = invoices.filter((i) => i.cardId === a.id);
    const current = mine.find((i) => i.closing > ctx.today) ?? null; // fatura ainda aberta para compras
    const next = current ? mine.find((i) => i.month === addMonths(current.month, 1)) ?? null : null;
    const toPay = mine.find((i) => new Decimal(i.remaining).greaterThan(0) && i.closing <= ctx.today) ?? null;
    const debt = money(new Decimal(a.balance).negated());
    const limit = a.creditLimit;
    return {
      account: a,
      debt,
      availableLimit: limit ? money(new Decimal(limit).minus(debt)) : null,
      limitUsedPercent: limit && new Decimal(limit).greaterThan(0) ? percent(debt, limit) : null,
      current, next, toPay,
    };
  });
  return c.json({ items });
});

cards.post('/cards', async (c) => {
  const body = await parseBody(c, creditCardSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_credit_card', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

/** Faturas de TODOS os cartões num intervalo (contas a pagar, dashboard). */
cards.get('/cards/invoices', async (c) => {
  const q = parseQuery(c, z.object({ from: yearMonth, to: yearMonth }));
  return c.json(await loadInvoices(c, q.from, q.to));
});

cards.get('/cards/:id/invoices', async (c) => {
  const id = uuidParam(c);
  const ctx = await householdCtx(c);
  const q = parseQuery(c, z.object({ from: yearMonth.optional(), to: yearMonth.optional() }));
  const month = monthOf(ctx.today);
  return c.json(await loadInvoices(c, q.from ?? addMonths(month, -6), q.to ?? addMonths(month, 12), id));
});

/** Lançamentos (parcelas e pagamentos) de uma fatura. */
cards.get('/cards/:id/invoices/:month/items', async (c) => {
  const id = uuidParam(c);
  const month = yearMonth.parse(c.req.param('month'));
  const rows = unwrap(await c.get('db').from('v_transactions').select(TX_COLUMNS)
    .eq('invoice_month', month).neq('kind', 'reversal').or(`account_id.eq.${id},counter_account_id.eq.${id}`)
    .order('kind').order('created_at'));
  return c.json(rows.map(toTransaction));
});

cards.get('/cards/purchases', async (c) => {
  const q = parseQuery(c, z.object({ cardId: z.uuid().optional(), status: z.enum(['confirmed', 'reversed', 'all']).default('confirmed') }));
  let query = c.get('db').from('v_card_purchases').select('*').order('purchase_date', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  if (q.cardId) query = query.eq('card_account_id', q.cardId);
  if (q.status !== 'all') query = query.eq('status', q.status);
  return c.json(unwrap(await query).map(toPurchase));
});

cards.post('/cards/purchases', async (c) => {
  const body = await parseBody(c, cardPurchaseSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_card_purchase', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

cards.post('/cards/purchases/:id/reverse', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, reverseSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('reverse_card_purchase', {
    p_id: id, p_person: body.createdByPersonId, p_reason: body.reason, p_idempotency_key: key, p_request_hash: hash,
  })));
});

cards.post('/cards/:id/pay', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, payInvoiceSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('pay_card_invoice', { p_card: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

/** Parcelas de uma compra, com a fatura atual e quais podem ser antecipadas. */
cards.get('/cards/purchases/:id/installments', async (c) => {
  const id = uuidParam(c);
  const ctx = await householdCtx(c);
  const db = c.get('db');
  const purchase = unwrap(await db.from('v_card_purchases').select('*').eq('id', id).maybeSingle());
  if (!purchase) return c.json({ error: { code: 'not_found', message: 'Compra não encontrada.', correlationId: c.get('correlationId') } }, 404);
  const card = unwrap(await db.from('v_accounts').select('closing_day,due_day').eq('id', purchase.card_account_id).single());
  const current = firstInvoice(ctx.today, card.closing_day, card.due_day);
  const rows = unwrap(await db.from('v_transactions').select(TX_COLUMNS).eq('card_purchase_id', id).eq('kind', 'expense')
    .order('invoice_month').order('installment_number'));
  const items = rows.map(toTransaction).map((t) => ({
    ...t,
    anticipable: t.status === 'confirmed' && t.installmentNumber !== null && (t.invoiceMonth ?? '') > current.month,
  }));
  return c.json({ purchase: toPurchase(purchase), currentInvoice: current, items });
});

cards.post('/cards/purchases/:id/anticipate', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, anticipateSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('anticipate_card_installments', { p_purchase: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});
