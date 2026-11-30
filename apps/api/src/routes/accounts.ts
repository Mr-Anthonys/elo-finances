import { Hono } from 'hono';
import { accountCreateSchema, accountUpdateSchema, valuationSchema } from '@elo/shared/schemas';
import { add, money } from '@elo/shared/money';
import Decimal from 'decimal.js';
import type { AppEnv } from '../lib/env.js';
import { idempotency, parseBody, unwrap, unwrapMaybe, uuidParam, must } from '../lib/util.js';
import { toAccount, toTransaction, TX_COLUMNS } from '../repositories/mappers.js';
import { householdCtx } from '../services/context.js';

export const accounts = new Hono<AppEnv>();

accounts.get('/accounts', async (c) => {
  await householdCtx(c);
  const includeArchived = c.req.query('archived') === 'true';
  let q = c.get('db').from('v_accounts').select('*').order('kind').order('created_at');
  if (!includeArchived) q = q.eq('archived', false);
  const items = unwrap(await q).map(toAccount);
  const cash = items.filter((a) => a.kind === 'cash');
  const inv = items.filter((a) => a.kind === 'investment');
  const cardsList = items.filter((a) => a.kind === 'credit_card');
  const available = add(...cash.map((a) => a.balance));
  const invested = add(...inv.map((a) => a.balance));
  const cardBalance = add(...cardsList.map((a) => a.balance)); // negativo = dívida
  return c.json({
    items,
    totals: {
      available,
      invested,
      // Patrimônio acompanhado = disponível + investimentos − dívida dos cartões.
      // Metas NÃO somam (são destinações); FGTS NÃO entra (patrimônio restrito).
      tracked: add(available, invested, cardBalance),
      cardDebt: money(new Decimal(cardBalance).negated()),
      netContributed: add(...inv.map((a) => a.netContributed)),
      allocated: add(...items.map((a) => a.allocated)),
    },
  });
});

accounts.post('/accounts', async (c) => {
  const body = await parseBody(c, accountCreateSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('create_account', { p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

accounts.patch('/accounts/:id', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, accountUpdateSchema);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.institution !== undefined) patch.institution = body.institution;
  if (body.indexer !== undefined) patch.indexer = body.indexer;
  if (body.liquidity !== undefined) patch.liquidity = body.liquidity;
  if (body.maturityDate !== undefined) patch.maturity_date = body.maturityDate;
  if (body.archived !== undefined) patch.archived = body.archived;
  must(unwrapMaybe(await c.get('db').from('accounts').update(patch).eq('id', id).select('id').maybeSingle()));
  const row = must(unwrapMaybe(await c.get('db').from('v_accounts').select('*').eq('id', id).maybeSingle()));
  return c.json(toAccount(row));
});

accounts.post('/accounts/:id/valuations', async (c) => {
  const id = uuidParam(c);
  const body = await parseBody(c, valuationSchema);
  const { key, hash } = await idempotency(c, body);
  const res = unwrap(await c.get('db').rpc('record_valuation', { p_account: id, p: body, p_idempotency_key: key, p_request_hash: hash }));
  return c.json(res, res.replayed ? 200 : 201);
});

/** Histórico de movimentos de uma conta (aportes, resgates, reavaliações). */
accounts.get('/accounts/:id/history', async (c) => {
  const id = uuidParam(c);
  const rows = unwrap(await c.get('db').from('v_transactions').select(`${TX_COLUMNS},details`)
    .or(`account_id.eq.${id},counter_account_id.eq.${id}`).neq('kind', 'reversal')
    .order('event_date', { ascending: false }).order('created_at', { ascending: false }).limit(200));
  return c.json(rows.map((r: Record<string, any>) => ({ ...toTransaction(r), marketValue: r.details?.marketValue ?? null }))); // eslint-disable-line @typescript-eslint/no-explicit-any
});
