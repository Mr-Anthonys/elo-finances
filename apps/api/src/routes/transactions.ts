import { Hono } from 'hono';
import type { Context } from 'hono';
import { transactionCreateSchema, transactionUpdateSchema, reverseSchema, transactionQuerySchema, transferSchema, type TransactionQuery } from '@elo/shared/schemas';
import { monthRange } from '@elo/shared/dates';
import type { AppEnv } from '../lib/env.js';
import { idempotency, parseBody, parseQuery, unwrap, unwrapMaybe, uuidParam, must, likePattern } from '../lib/util.js';
import { TX_COLUMNS, toTransaction } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';
import { transactionsCsv } from '../services/csv.js';

export const transactions = new Hono<AppEnv>();

const KIND_LABEL: Record<string, string> = {
  income: 'Receita', expense: 'Despesa', transfer: 'Transferência', contribution: 'Aporte', redemption: 'Resgate',
  valuation: 'Reavaliação', opening_balance: 'Saldo inicial', reversal: 'Estorno',
};

/** Monta a consulta com TODOS os filtros no servidor (lista e CSV usam a mesma). */
function filtered(c: Context<AppEnv>, q: TransactionQuery, opts: { count?: boolean } = {}) {
  let query = c.get('db').from('v_transactions').select(TX_COLUMNS, opts.count ? { count: 'exact' } : undefined);
  if (q.month) {
    const r = monthRange(q.month);
    query = query.gte('event_date', r.start).lt('event_date', r.endExclusive);
  }
  if (q.from) query = query.gte('event_date', q.from);
  if (q.to) query = query.lte('event_date', q.to);
  if (q.kind !== 'all') query = query.eq('kind', q.kind);
  else query = query.neq('kind', 'reversal');
  if (q.status === 'active') query = query.eq('status', 'confirmed');
  if (q.status === 'reversed') query = query.eq('status', 'reversed');
  if (q.person) query = query.eq('created_by_person_id', q.person);
  if (q.accountId) query = query.or(`account_id.eq.${q.accountId},counter_account_id.eq.${q.accountId}`);
  if (q.categoryId) query = query.eq('category_id', q.categoryId);
  if (q.search) {
    const p = likePattern(q.search);
    query = query.or(`description.ilike.${JSON.stringify(p)},category_name.ilike.${JSON.stringify(p)}`);
  }
  return query.order('event_date', { ascending: false }).order('created_at', { ascending: false });
}

transactions.get('/transactions', async (c) => {
  const q = parseQuery(c, transactionQuerySchema);
  await householdCtx(c);
  const from = (q.page - 1) * q.pageSize;
  const res = await filtered(c, q, { count: true }).range(from, from + q.pageSize - 1);
  const rows = unwrap(res);
  return c.json({ items: rows.map(toTransaction), total: res.count ?? rows.length, page: q.page, pageSize: q.pageSize });
});

transactions.get('/transactions/:id', async (c) => {
  const id = uuidParam(c);
  const row = must(unwrapMaybe(await c.get('db').from('v_transactions').select(TX_COLUMNS).eq('id', id).maybeSingle()));
  return c.json(toTransaction(row));
});

transactions.post('/transactions', async (c) => {
  const body = await parseBody(c, transactionCreateSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_transaction', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

/** Transferência/aporte/resgate: o tipo é derivado das contas de origem e destino. */
transactions.post('/transfers', async (c) => {
  const body = await parseBody(c, transferSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_transaction', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

transactions.patch('/transactions/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, transactionUpdateSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('update_transaction', { p_id: id, p: body, p_idempotency_key: key, p_request_hash: hash })));
});

transactions.post('/transactions/:id/reverse', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, reverseSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('reverse_transaction', {
    p_id: id, p_person: body.createdByPersonId, p_reason: body.reason, p_idempotency_key: key, p_request_hash: hash,
  })));
});

transactions.get('/exports/transactions.csv', async (c) => {
  const q = parseQuery(c, transactionQuerySchema);
  const ctx = await householdCtx(c);
  const rows = unwrap(await filtered(c, q).limit(10_000)).map(toTransaction);
  const people = new Map(ctx.people.map((p) => [p.id, p.name]));
  const csv = transactionsCsv(rows.reverse(), (id) => people.get(id) ?? '', (k) => KIND_LABEL[k] ?? k);
  const name = `Elo_Lancamentos_${q.month ?? ctx.today}.csv`;
  return c.body(csv, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${name}"`,
  });
});
