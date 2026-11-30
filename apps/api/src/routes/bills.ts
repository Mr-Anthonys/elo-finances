import { Hono } from 'hono';
import { z } from 'zod';
import { billRuleSchema, billRuleUpdateSchema, occurrenceUpdateSchema, payOccurrenceSchema, deleteBillSchema, yearMonth } from '@elo/shared/schemas';
import { addMonths, monthOf } from '@elo/shared/dates';
import { add } from '@elo/shared/money';
import type { AppEnv } from '../lib/env.js';
import { idempotency, parseBody, parseQuery, unwrap, uuidParam } from '../lib/util.js';
import { toOccurrence, toRule } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';
import { ensureOccurrences } from '../services/bills.js';

export const bills = new Hono<AppEnv>();

bills.get('/bills', async (c) => {
  const q = parseQuery(c, z.object({ month: yearMonth.optional(), person: z.uuid().optional() }));
  const ctx = await householdCtx(c);
  const month = q.month ?? monthOf(ctx.today);
  await ensureOccurrences(c, addMonths(month < monthOf(ctx.today) ? month : monthOf(ctx.today), -2), month > monthOf(ctx.today) ? month : addMonths(monthOf(ctx.today), 1));
  // Excluídas pelo casal não aparecem (canceladas por pausa/fim continuam visíveis).
  let query = c.get('db').from('v_bill_occurrences').select('*').eq('competence', month)
    .or('cancel_reason.is.null,cancel_reason.neq.deleted').order('due_date').order('description');
  if (q.person) query = query.eq('responsible_person_id', q.person);
  const items = unwrap(await query).map(toOccurrence);
  const active = items.filter((o) => o.status !== 'canceled');
  const pending = active.filter((o) => o.status === 'pending');
  const paid = active.filter((o) => o.status === 'paid');
  // Pendências de competências anteriores (ainda em aberto) para não sumirem da vista.
  let overdueQ = c.get('db').from('v_bill_occurrences').select('*').eq('status', 'pending').lt('competence', month).order('due_date');
  if (q.person) overdueQ = overdueQ.eq('responsible_person_id', q.person);
  const overdue = unwrap(await overdueQ).map(toOccurrence);
  return c.json({
    month,
    items,
    overdueFromPrevious: overdue,
    totals: {
      committed: add(...active.map((o) => o.expectedAmount)),
      pending: add(...pending.map((o) => o.expectedAmount)),
      paid: add(...paid.map((o) => o.paidAmount ?? '0')),
      counts: { total: active.length, pending: pending.length, paid: paid.length },
    },
  });
});

bills.get('/bill-rules', async (c) => {
  const rows = unwrap(await c.get('db').from('v_bill_rules').select('*').order('due_day'));
  return c.json(rows.map(toRule));
});

bills.post('/bill-rules', async (c) => {
  const body = await parseBody(c, billRuleSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_bill_rule', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

bills.patch('/bill-rules/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, billRuleUpdateSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('update_bill_rule', { p_id: id, p: body, p_idempotency_key: key, p_request_hash: hash })));
});

bills.patch('/bill-occurrences/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, occurrenceUpdateSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('update_bill_occurrence', { p_id: id, p: body, p_idempotency_key: key, p_request_hash: hash })));
});

bills.post('/bill-occurrences/:id/pay', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, payOccurrenceSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('pay_bill_occurrence', { p_id: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

/** Excluir: só este mês (scope=this) ou deste mês em diante (scope=future). */
bills.post('/bill-occurrences/:id/delete', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, deleteBillSchema);
  const { key, hash } = await idempotency(c, body);
  return c.json(unwrap(await c.get('db').rpc('delete_bill', { p: { ...body, occurrenceId: id }, p_idempotency_key: key, p_request_hash: hash })));
});
