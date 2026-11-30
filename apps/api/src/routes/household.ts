import { Hono } from 'hono';
import { z } from 'zod';
import { onboardingSchema, householdUpdateSchema, categorySchema, holidaySchema } from '@elo/shared/schemas';
import { todayIn, DEFAULT_TZ, nationalHolidays } from '@elo/shared/dates';
import type { AppEnv } from '../lib/env.js';
import { ApiError } from '../lib/errors.js';
import { parseBody, unwrap, unwrapMaybe, uuidParam, must } from '../lib/util.js';
import { toHousehold, toCategory } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';

export const household = new Hono<AppEnv>();

household.get('/me', async (c) => {
  const db = c.get('db');
  const h = unwrapMaybe(await db.from('households').select('*').maybeSingle());
  const people = h ? unwrap(await db.from('household_people').select('id,name,position')) : [];
  return c.json({
    userId: c.get('userId'),
    email: c.get('email'),
    household: h ? toHousehold(h, people) : null,
    today: todayIn(h?.timezone ?? DEFAULT_TZ),
  });
});

household.post('/household/onboarding', async (c) => {
  const body = await parseBody(c, onboardingSchema);
  const res = unwrap(await c.get('db').rpc('complete_onboarding', { p: body }));
  return c.json(res, res.alreadyExisted ? 200 : 201);
});

household.patch('/household', async (c) => {
  const body = await parseBody(c, householdUpdateSchema);
  const db = c.get('db');
  const ctx = await householdCtx(c);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.city) patch.city = body.city;
  if (body.state) patch.state = body.state;
  if (body.preferences) patch.preferences = { ...ctx.preferences, ...body.preferences };
  if (Object.keys(patch).length) unwrap(await db.from('households').update(patch).eq('id', ctx.id).select('id').single());
  if (body.people) {
    const valid = new Set(ctx.people.map((p) => p.id));
    if (!body.people.every((p) => valid.has(p.id))) throw new ApiError(422, 'validation_error', 'Pessoa não pertence a este casal.');
    for (const p of body.people) unwrap(await db.from('household_people').update({ name: p.name }).eq('id', p.id).select('id').single());
  }
  return c.json({ ok: true });
});

// ---- Categorias ----
household.get('/categories', async (c) => {
  const rows = unwrap(await c.get('db').from('categories').select('*').order('kind').order('name'));
  return c.json(rows.map(toCategory));
});

household.post('/categories', async (c) => {
  const body = await parseBody(c, categorySchema);
  const ctx = await householdCtx(c);
  const row = unwrap(await c.get('db').from('categories').insert({ ...body, household_id: ctx.id }).select('*').single());
  return c.json(toCategory(row), 201);
});

household.patch('/categories/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, categorySchema.partial().extend({ archived: z.boolean().optional() }));
  const row = must(unwrapMaybe(await c.get('db').from('categories').update(body).eq('id', id).select('*').maybeSingle()));
  return c.json(toCategory(row));
});

// ---- Feriados locais ----
household.get('/holidays', async (c) => {
  const ctx = await householdCtx(c);
  const year = Number(c.req.query('year') ?? ctx.today.slice(0, 4));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new ApiError(422, 'validation_error', 'Ano inválido.');
  const local = unwrap(await c.get('db').from('household_holidays').select('id,date,name,scope').order('date'));
  return c.json({ national: nationalHolidays(year), local });
});

household.post('/holidays', async (c) => {
  const body = await parseBody(c, holidaySchema);
  const ctx = await householdCtx(c);
  const row = unwrap(await c.get('db').from('household_holidays').insert({ ...body, household_id: ctx.id }).select('id,date,name,scope').single());
  return c.json(row, 201);
});

household.delete('/holidays/:id', async (c) => {
  const id = uuidParam(c);
  must(unwrapMaybe(await c.get('db').from('household_holidays').delete().eq('id', id).select('id').maybeSingle()));
  return c.body(null, 204);
});

// ---- Exportação completa dos dados do casal (JSON) ----
household.get('/exports/household.json', async (c) => {
  const db = c.get('db');
  const ctx = await householdCtx(c);
  const tables = ['households', 'household_people', 'categories', 'v_accounts', 'v_transactions', 'v_bill_rules', 'v_bill_occurrences', 'v_salary_contracts', 'v_payrolls', 'v_goals', 'household_holidays'] as const;
  const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), timezone: ctx.timezone };
  for (const t of tables) data[t] = unwrap(await db.from(t).select('*').limit(50_000));
  c.header('Content-Disposition', `attachment; filename="Elo_Dados_${ctx.today}.json"`);
  return c.json(data);
});
