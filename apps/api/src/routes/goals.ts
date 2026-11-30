import { Hono } from 'hono';
import { z } from 'zod';
import { goalSchema, goalUpdateSchema, goalAllocateSchema } from '@elo/shared/schemas';
import type { AppEnv } from '../lib/env.js';
import { idempotency, parseBody, parseQuery, unwrap, unwrapMaybe, uuidParam, must } from '../lib/util.js';
import { toGoal } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';

export const goals = new Hono<AppEnv>();

const toRow = (b: Partial<z.infer<typeof goalSchema>> & { status?: string }) => {
  const r: Record<string, unknown> = {};
  if (b.name !== undefined) r.name = b.name;
  if (b.kind !== undefined) r.kind = b.kind;
  if (b.targetAmount !== undefined) r.target_amount = b.targetAmount;
  if (b.targetDate !== undefined) r.target_date = b.targetDate;
  if (b.priority !== undefined) r.priority = b.priority;
  if (b.reason !== undefined) r.reason = b.reason;
  if (b.debtBalance !== undefined) r.debt_balance = b.debtBalance;
  if (b.debtRate !== undefined) r.debt_rate = b.debtRate;
  if (b.debtRateUnit !== undefined) r.debt_rate_unit = b.debtRateUnit;
  if (b.debtTermMonths !== undefined) r.debt_term_months = b.debtTermMonths;
  if (b.status !== undefined) r.status = b.status;
  return r;
};

goals.get('/goals', async (c) => {
  const q = parseQuery(c, z.object({ status: z.enum(['active', 'completed', 'archived', 'all']).default('all') }));
  const ctx = await householdCtx(c);
  let query = c.get('db').from('v_goals').select('*').order('status').order('priority').order('target_date');
  if (q.status !== 'all') query = query.eq('status', q.status);
  return c.json(unwrap(await query).map((r: Record<string, unknown>) => toGoal(r, ctx.today)));
});

goals.post('/goals', async (c) => {
  const body = await parseBody(c, goalSchema);
  const ctx = await householdCtx(c);
  const row = unwrap(await c.get('db').from('goals').insert({ ...toRow(body), household_id: ctx.id }).select('id').single());
  return c.json(row, 201);
});

goals.patch('/goals/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, goalUpdateSchema);
  must(unwrapMaybe(await c.get('db').from('goals').update(toRow(body)).eq('id', id).select('id').maybeSingle()));
  const ctx = await householdCtx(c);
  const row = must(unwrapMaybe(await c.get('db').from('v_goals').select('*').eq('id', id).maybeSingle()));
  return c.json(toGoal(row, ctx.today));
});

goals.get('/goals/:id/history', async (c) => {
  const id = uuidParam(c);
  const rows = unwrap(await c.get('db').from('goal_allocations')
    .select('id,account_id,amount::text,kind,allocation_date,event_id,created_by_person_id,created_at')
    .eq('goal_id', id).order('created_at', { ascending: false }).limit(200));
  return c.json(rows);
});

/** "Guardar": new_money (aporte + alocação), existing (só aloca), release (libera). */
goals.post('/goals/:id/allocate', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, goalAllocateSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('allocate_goal', { p_goal: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});
