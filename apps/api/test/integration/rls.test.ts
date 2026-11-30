import { beforeAll, describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { callApi, createCouple, env, idem, type Couple } from './helpers.js';

let A: Couple;
let B: Couple;
let txA: string;

beforeAll(async () => {
  [A, B] = await Promise.all([createCouple('rlsA', '500.00'), createCouple('rlsB', '700.00')]);
  const r = await A.api('POST', '/api/v1/transactions', {
    kind: 'expense', description: 'Mercado A', amount: '100.00', date: '2026-11-10', accountId: A.cashId,
    categoryId: A.categories['Alimentação'], createdByPersonId: A.p1,
  });
  expect(r.status).toBe(201);
  txA = r.body.id;
}, 60_000);

describe('isolamento entre casais (RLS)', () => {
  it('cada casal só lê os próprios dados via Data API', async () => {
    for (const table of ['households', 'household_people', 'accounts', 'financial_events', 'ledger_entries', 'categories', 'v_transactions', 'v_accounts', 'audit_log']) {
      const { data, error } = await B.db.from(table).select(table === 'households' ? 'id' : 'household_id');
      expect(error, table).toBeNull();
      for (const row of data as Array<Record<string, string>>) {
        expect(row.household_id ?? row.id, table).toBe(B.householdId);
      }
    }
  });

  it('ID forjado de outro casal responde 404 na API (sem revelar existência)', async () => {
    const r = await B.api('GET', `/api/v1/transactions/${txA}`);
    expect(r.status).toBe(404);
    const rev = await B.api('POST', `/api/v1/transactions/${txA}/reverse`, { createdByPersonId: B.p1, reason: 'invasão' });
    expect(rev.status).toBe(404);
  });

  it('RPC com conta de outro casal é recusada', async () => {
    const r = await B.api('POST', '/api/v1/transactions', {
      kind: 'income', description: 'X', amount: '10.00', date: '2026-11-10', accountId: A.cashId, createdByPersonId: B.p1,
    });
    expect(r.status).toBe(404);
    const { error } = await B.db.rpc('create_transaction', {
      p: { kind: 'income', description: 'X', amount: '10', date: '2026-11-10', accountId: A.cashId, createdByPersonId: B.p1 },
      p_idempotency_key: idem(), p_request_hash: 'x',
    });
    expect(error?.code).toBe('PT404');
  });

  it('perfil de outro casal em "quem incluiu" é recusado', async () => {
    const r = await B.api('POST', '/api/v1/transactions', {
      kind: 'income', description: 'X', amount: '10.00', date: '2026-11-10', accountId: B.cashId, createdByPersonId: A.p1,
    });
    expect(r.status).toBe(422);
  });

  it('"quem incluiu" é obrigatório', async () => {
    const r = await B.api('POST', '/api/v1/transactions', { kind: 'income', description: 'X', amount: '10.00', date: '2026-11-10', accountId: B.cashId });
    expect(r.status).toBe(422);
    expect(r.body.error.fields.createdByPersonId).toBeTruthy();
  });

  it('escrita direta no livro-razão é negada', async () => {
    const ins = await B.db.from('financial_events').insert({
      household_id: B.householdId, kind: 'income', description: 'fraude', amount: 1000, event_date: '2026-11-10', account_id: B.cashId, created_by_person_id: B.p1,
    });
    expect(ins.error).not.toBeNull();
    const led = await B.db.from('ledger_entries').insert({ household_id: B.householdId, event_id: txA, account_id: B.cashId, amount: 1, entry_date: '2026-11-10' });
    expect(led.error).not.toBeNull();
  });

  it('não é possível criar categoria nem mover registro para outro casal', async () => {
    const ins = await B.db.from('categories').insert({ household_id: A.householdId, name: 'Invasão', kind: 'expense' });
    expect(ins.error).not.toBeNull();
    const own = await B.db.from('categories').insert({ household_id: B.householdId, name: 'Pets', kind: 'expense' }).select('id').single();
    expect(own.error).toBeNull();
    const move = await B.db.from('categories').update({ household_id: A.householdId }).eq('id', own.data!.id).select('id');
    expect(move.error).not.toBeNull();
    const hh = await B.db.from('households').update({ owner_user_id: '00000000-0000-0000-0000-000000000000' }).eq('id', B.householdId);
    expect(hh.error).not.toBeNull();
    // Marcar como demonstração só é possível por rotina de servidor (chave secreta).
    const demo = await B.db.from('households').update({ is_demo: true }).eq('id', B.householdId);
    expect(demo.error).not.toBeNull();
  });

  it('atualizar meta de outro casal não afeta nenhuma linha', async () => {
    const g = await A.api('POST', '/api/v1/goals', { name: 'Viagem A', kind: 'travel', targetAmount: '1000.00', targetDate: '2027-06-01' });
    const upd = await B.db.from('goals').update({ name: 'hackeado' }).eq('id', g.body.id).select('id');
    expect(upd.data).toEqual([]);
    const api = await B.api('PATCH', `/api/v1/goals/${g.body.id}`, { name: 'hackeado' });
    expect(api.status).toBe(404);
  });

  it('views e RPCs de leitura não contornam o isolamento', async () => {
    const dash = await B.db.rpc('dashboard_summary', { p_month: '2026-11' });
    expect(dash.data.expense).toBe('0');
    const totals = await B.db.rpc('monthly_totals', { p_from: '2026-11', p_to: '2026-11' });
    expect(totals.data[0].expense).toBe('0');
  });

  it('usuário anônimo não lê nada', async () => {
    const anon = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const { data } = await anon.from('financial_events').select('id');
    expect(data ?? []).toEqual([]);
    const rpc = await anon.rpc('create_transaction', { p: {}, p_idempotency_key: idem(), p_request_hash: 'x' });
    expect(rpc.error).not.toBeNull();
  });

  it('onboarding é idempotente (um usuário = um casal)', async () => {
    const r = await A.api('POST', '/api/v1/household/onboarding', {
      person1: 'Outra', person2: 'Pessoa', city: 'Rio', state: 'RJ', openingBalance: '999.00', startDate: '2026-01-01',
    });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: A.householdId, alreadyExisted: true });
  });
});

describe('sessão', () => {
  it('sem token → 401', async () => {
    expect((await callApi(null, 'GET', '/api/v1/dashboard')).status).toBe(401);
  });
  it('token com assinatura adulterada → 401 (leitura e escrita)', async () => {
    const [h, p] = A.token.split('.');
    const forged = `${h}.${p}.assinaturaInvalida`;
    expect((await callApi(forged, 'GET', '/api/v1/dashboard')).status).toBe(401);
    expect((await callApi(forged, 'POST', '/api/v1/transactions', { kind: 'income' })).status).toBe(401);
  });
  it('token expirado → 401', async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const [h] = A.token.split('.');
    const payload = JSON.parse(Buffer.from(A.token.split('.')[1]!, 'base64url').toString());
    const expired = `${h}.${enc({ ...payload, exp: 1_600_000_000 })}.x`;
    expect((await callApi(expired, 'GET', '/api/v1/me')).status).toBe(401);
  });
  it('chave publishable no lugar do JWT → 401', async () => {
    expect((await callApi(env.SUPABASE_PUBLISHABLE_KEY, 'GET', '/api/v1/me')).status).toBe(401);
  });
  it('resposta privada nunca é cacheável', async () => {
    const r = await A.api('GET', '/api/v1/me');
    expect(r.headers.get('cache-control')).toContain('no-store');
  });
});
