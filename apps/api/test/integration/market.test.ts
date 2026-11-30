import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncMarket } from '../../src/services/market.js';
import { admin, app, callApi, createCouple, env } from './helpers.js';

/*
 * Os testes usam um relógio FICTÍCIO em 2031 e dados fictícios com referência
 * em 2031. Assim: (1) nada do que gravam aparece como "atual" (a view só mostra
 * referência ≤ hoje real) e (2) a limpeza remove exatamente o que foi criado.
 */
const FAKE = (iso: string) => new Date(`${iso}T12:00:00Z`);
let startedAt = '';
beforeAll(() => { startedAt = new Date().toISOString(); });
afterAll(async () => {
  await admin.from('market_observations').delete().gte('fetched_at', '2031-01-01');
  await admin.from('market_sync_runs').delete().gte('started_at', startedAt);
});

const json = (rows: Array<{ data: string; valor: string }>) => new Response(JSON.stringify(rows));

describe('sincronização de mercado', () => {
  it('grava somente referência ≤ hoje (Meta Selic publica datas futuras)', async () => {
    const fake = async (url: string) => {
      if (url.includes('sgs.432/')) return json([{ data: '20/11/2031', valor: '9.50' }, { data: '25/11/2031', valor: '9.50' }, { data: '09/12/2031', valor: '9.50' }]);
      return json([{ data: '01/10/2031', valor: '0.30' }]);
    };
    const r = await syncMarket(admin, 'manual', fake, FAKE('2031-11-26'));
    expect(r.status).toBe('success');
    const { data } = await admin.from('market_observations').select('ref_date').eq('series_code', 'selic_meta').gt('ref_date', '2031-11-26');
    expect(data).toEqual([]);
    const { data: stored } = await admin.from('market_observations').select('ref_date').eq('series_code', 'selic_meta').gte('ref_date', '2031-01-01');
    expect(stored).toHaveLength(2);
  });

  it('dados com referência futura nunca aparecem como valor vigente', async () => {
    const { data } = await admin.from('v_market_latest').select('ref_date');
    for (const r of data ?? []) if (r.ref_date) expect(r.ref_date < '2031-01-01').toBe(true);
  });

  it('falha do fornecedor preserva o último dado válido e registra a execução', async () => {
    const before = await admin.from('v_market_latest').select('code,value,ref_date').eq('code', 'selic_meta').single();
    const failing = async () => new Response('', { status: 503 });
    const r = await syncMarket(admin, 'manual', failing, FAKE('2031-11-27'));
    expect(r.status).toBe('failed');
    const after = await admin.from('v_market_latest').select('code,value,ref_date,last_run').eq('code', 'selic_meta').single();
    expect(after.data!.value).toBe(before.data!.value);
    expect(after.data!.ref_date).toBe(before.data!.ref_date); // não finge atualização
    expect(after.data!.last_run.status).toBe('failed');

    const C = await createCouple('mkt');
    const m = await C.api('GET', '/api/v1/market');
    const selic = m.body.indicators.find((i: { code: string }) => i.code === 'selic_meta');
    expect(selic.value).toBe(before.data!.value);
    expect(selic.lastSync.status).toBe('failed');
    expect(selic.lastSync.message).toMatch(/último dado válido/);
  });

  it('cron é idempotente no mesmo dia', async () => {
    const ok = async () => json([{ data: '02/01/2031', valor: '9.50' }]);
    const now = FAKE('2031-01-02');
    const first = await syncMarket(admin, 'cron', ok, now);
    const second = await syncMarket(admin, 'cron', ok, now);
    expect(first.status).toBe('success');
    expect(second.status).toBe('skipped');
  });

  it('usuários não escrevem no cache de mercado', async () => {
    const C = await createCouple('mkt2');
    const ins = await C.db.from('market_observations').insert({ series_code: 'selic_meta', ref_date: '2026-11-26', value: 99 });
    expect(ins.error).not.toBeNull();
  });
});

describe('rota do job', () => {
  it('exige CRON_SECRET', async () => {
    expect((await callApi(null, 'GET', '/api/internal/jobs/market-refresh')).status).toBe(401);
    const wrong = await app.request('/api/internal/jobs/market-refresh', { headers: { Authorization: 'Bearer errado' } }, env);
    expect(wrong.status).toBe(401);
  });
  it('fica desligada quando MARKET_SYNC_ENABLED=false (previews)', async () => {
    const res = await app.request('/api/internal/jobs/market-refresh', { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } }, { ...env, MARKET_SYNC_ENABLED: 'false' });
    expect(res.status).toBe(409);
  });
});
