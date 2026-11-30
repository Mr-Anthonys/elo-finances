-- =============================================================================
-- Mercado: cache compartilhado de séries oficiais (BCB/SGS). Leitura para
-- usuários autenticados; escrita SOMENTE pelo job do servidor (chave secreta).
-- =============================================================================

create table public.market_series (
  code text primary key,
  name text not null,
  provider text not null default 'BCB/SGS',
  provider_series_id int not null,
  unit text not null,
  periodicity text not null,
  description text not null,
  source_url text not null,
  active boolean not null default true
);

create table public.market_observations (
  series_code text not null references public.market_series (code),
  ref_date date not null,
  value numeric(18, 6) not null,
  fetched_at timestamptz not null default now(),
  primary key (series_code, ref_date)
);

create table public.market_sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  trigger text not null check (trigger in ('cron', 'http', 'manual')),
  run_key text unique,
  details jsonb not null default '{}'::jsonb
);

alter table public.market_series enable row level security;
alter table public.market_observations enable row level security;
alter table public.market_sync_runs enable row level security;
create policy market_series_read on public.market_series for select to authenticated using (true);
create policy market_obs_read on public.market_observations for select to authenticated using (true);
create policy market_runs_read on public.market_sync_runs for select to authenticated using (true);
revoke all on public.market_series, public.market_observations, public.market_sync_runs from anon;
revoke insert, update, delete on public.market_series, public.market_observations, public.market_sync_runs from authenticated;
grant select on public.market_series, public.market_observations, public.market_sync_runs to authenticated;
grant all on public.market_series, public.market_observations, public.market_sync_runs to service_role;

-- Séries conferidas no portal de dados abertos do BCB (26/11/2026).
-- ATENÇÃO: a série 432 publica datas FUTURAS (vigência até a próxima reunião do
-- Copom). A leitura usa sempre a última observação com data ≤ hoje.
insert into public.market_series (code, name, provider_series_id, unit, periodicity, description, source_url) values
  ('selic_meta', 'Meta Selic', 432, '% a.a.', 'diária (vigência)',
   'Taxa de juros — Meta Selic definida pelo Copom. Não é a Selic efetiva nem o retorno de um produto.',
   'https://dadosabertos.bcb.gov.br/dataset/432-taxa-de-juros---meta-selic-definida-pelo-copom'),
  ('cdi_anual', 'CDI anualizado', 4389, '% a.a. (base 252)', 'diária (dias úteis)',
   'Taxa DI/CDI anualizada base 252. Referência de mercado, não a rentabilidade de uma posição.',
   'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/1?formato=json'),
  ('ipca_mensal', 'IPCA mensal', 433, '% no mês', 'mensal',
   'Índice Nacional de Preços ao Consumidor Amplo — variação mensal (IBGE).',
   'https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/1?formato=json'),
  ('ipca_12m', 'IPCA 12 meses', 13522, '% em 12 meses', 'mensal',
   'IPCA acumulado em 12 meses (IBGE).',
   'https://api.bcb.gov.br/dados/serie/bcdata.sgs.13522/dados/ultimos/1?formato=json');

-- Último valor válido por série (referência ≤ hoje em São Paulo) + última sincronização.
create view public.v_market_latest with (security_invoker = true) as
select s.code, s.name, s.unit, s.periodicity, s.description, s.source_url, s.provider,
  o.value::text as value, o.ref_date, o.fetched_at,
  (select jsonb_build_object('status', r.status, 'finishedAt', r.finished_at, 'details', r.details)
     from public.market_sync_runs r where r.finished_at is not null order by r.finished_at desc limit 1) as last_run
from public.market_series s
left join lateral (
  select x.value, x.ref_date, x.fetched_at from public.market_observations x
  where x.series_code = s.code and x.ref_date <= (now() at time zone 'America/Sao_Paulo')::date
  order by x.ref_date desc limit 1
) o on true
where s.active;
grant select on public.v_market_latest to authenticated;
