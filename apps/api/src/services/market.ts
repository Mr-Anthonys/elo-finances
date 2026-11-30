import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, todayIn } from '@elo/shared/dates';

/**
 * Sincronização das séries oficiais do BCB/SGS. As URLs são FIXAS (montadas a
 * partir do código da série gravado no banco) — nunca aceitamos URL do usuário.
 */
export const SGS_BASE = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.';

export interface SgsPoint { refDate: string; value: string }

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Converte a resposta do SGS ([{data:"dd/mm/aaaa", valor:"13.75"}]) validando formato. */
export function parseSgs(json: unknown): SgsPoint[] {
  if (!Array.isArray(json)) throw new Error('Resposta do SGS em formato inesperado.');
  return json.map((row) => {
    const r = row as { data?: unknown; valor?: unknown };
    if (typeof r.data !== 'string' || !/^\d{2}\/\d{2}\/\d{4}$/.test(r.data)) throw new Error('Data inválida na série.');
    if (typeof r.valor !== 'string' || !/^-?\d+(\.\d+)?$/.test(r.valor)) throw new Error('Valor inválido na série.');
    const [d, m, y] = r.data.split('/');
    return { refDate: `${y}-${m}-${d}`, value: r.valor };
  });
}

const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Busca por INTERVALO de datas terminando hoje. Não usamos "últimos N": na série
 * 432 (Meta Selic) os últimos pontos são datas futuras de vigência, e "últimos N"
 * pode não trazer nenhuma referência até hoje.
 */
export function sgsUrl(seriesId: number, from: string, to: string): string {
  if (!Number.isInteger(seriesId) || seriesId <= 0) throw new Error('Série inválida.');
  return `${SGS_BASE}${seriesId}/dados?formato=json&dataInicial=${br(from)}&dataFinal=${br(to)}`;
}

export async function fetchSgs(seriesId: number, range: { from: string; to: string }, fetchImpl: FetchLike = fetch, attempts = 3): Promise<SgsPoint[]> {
  const url = sgsUrl(seriesId, range.from, range.to);
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(8_000), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      // O SGS às vezes devolve corpo vazio sob carga: trata como falha temporária.
      if (!text.trim()) throw new Error('Resposta vazia');
      return parseSgs(JSON.parse(text)).sort((a, b) => a.refDate.localeCompare(b.refDate));
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 400 * 3 ** i));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export interface SyncResult { status: 'success' | 'partial' | 'failed' | 'skipped'; runId: number | null; series: Record<string, { ok: boolean; stored?: number; latest?: string; error?: string }> }

/**
 * Executa uma sincronização registrada. Em falha, NADA é apagado: o último dado
 * válido continua disponível com sua data de referência original.
 */
export async function syncMarket(db: SupabaseClient, trigger: 'cron' | 'http' | 'manual', fetchImpl: FetchLike = fetch, now = new Date()): Promise<SyncResult> {
  const today = todayIn('America/Sao_Paulo', now);
  // Idempotência do agendamento: no máximo uma execução de cron bem-sucedida por dia.
  const runKey = trigger === 'cron' ? `cron:${today}` : null;
  if (runKey) {
    const { data: done } = await db.from('market_sync_runs').select('id,status').eq('run_key', runKey).maybeSingle();
    if (done && done.status === 'success') return { status: 'skipped', runId: done.id, series: {} };
    if (done) await db.from('market_sync_runs').update({ run_key: `${runKey}:retry:${now.getTime()}` }).eq('id', done.id);
  }
  const { data: run, error: runErr } = await db.from('market_sync_runs').insert({ trigger, run_key: runKey }).select('id').single();
  if (runErr) throw new Error(`Não foi possível registrar a execução: ${runErr.message}`);

  const { data: series, error } = await db.from('market_series').select('code,provider_series_id,periodicity').eq('active', true);
  if (error) throw new Error(error.message);

  const out: SyncResult['series'] = {};
  for (const s of series ?? []) {
    try {
      const monthly = s.periodicity.startsWith('mensal');
      const points = (await fetchSgs(s.provider_series_id, { from: addDays(today, monthly ? -120 : -20), to: today }, fetchImpl))
        // Meta Selic publica datas futuras (vigência): guardamos só referência ≤ hoje.
        .filter((p) => p.refDate <= today);
      if (!points.length) throw new Error('Nenhuma observação com data de referência até hoje.');
      const rows = points.map((p) => ({ series_code: s.code, ref_date: p.refDate, value: p.value, fetched_at: now.toISOString() }));
      const { error: upErr } = await db.from('market_observations').upsert(rows, { onConflict: 'series_code,ref_date' });
      if (upErr) throw new Error(upErr.message);
      out[s.code] = { ok: true, stored: rows.length, latest: points.at(-1)!.refDate };
    } catch (err) {
      out[s.code] = { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : 'erro' };
    }
  }
  const oks = Object.values(out).filter((v) => v.ok).length;
  const status: SyncResult['status'] = oks === 0 ? 'failed' : oks === Object.keys(out).length ? 'success' : 'partial';
  await db.from('market_sync_runs').update({ status, finished_at: new Date().toISOString(), details: out }).eq('id', run!.id);
  return { status, runId: run!.id, series: out };
}

/** Comparação em tempo constante para o segredo do job. */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
