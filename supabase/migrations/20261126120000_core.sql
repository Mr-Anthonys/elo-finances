-- =============================================================================
-- Elo — núcleo: casal, pessoas, categorias, contas, feriados, auditoria,
-- idempotência e funções auxiliares.
--
-- Modelo de segurança (ver docs/BANCO_E_RLS.md):
--  * Toda tabela privada tem household_id + RLS.
--  * FKs compostas (household_id, id) garantem que referências pertencem ao
--    MESMO casal, inclusive em escritas diretas pela Data API.
--  * Tabelas do livro-razão não têm política de escrita: só mudam por funções
--    SECURITY DEFINER (search_path vazio, objetos qualificados, auth.uid()
--    validado, EXECUTE restrito a authenticated).
-- =============================================================================

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Erros de negócio: SQLSTATE PTxxx é traduzido pelo PostgREST em HTTP xxx.
-- ---------------------------------------------------------------------------
create or replace function app.raise_conflict(p_message text) returns void
language plpgsql volatile set search_path = '' as $$
begin raise exception using errcode = 'PT409', message = p_message; end $$;

create or replace function app.raise_invalid(p_message text) returns void
language plpgsql volatile set search_path = '' as $$
begin raise exception using errcode = 'PT422', message = p_message; end $$;

create or replace function app.raise_not_found(p_message text default 'Registro não encontrado.') returns void
language plpgsql volatile set search_path = '' as $$
begin raise exception using errcode = 'PT404', message = p_message; end $$;

-- ---------------------------------------------------------------------------
-- Casal
-- ---------------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users (id) on delete cascade,
  name text check (name is null or char_length(name) between 1 and 60),
  city text not null check (char_length(city) between 1 and 80),
  state char(2) not null check (state ~ '^[A-Z]{2}$'),
  timezone text not null default 'America/Sao_Paulo',
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  start_date date not null,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.households is 'Um casal = um acesso compartilhado (auth.users). owner_user_id é imutável.';

create table public.household_people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  position smallint not null check (position in (1, 2)),
  name text not null check (char_length(name) between 1 and 24),
  created_at timestamptz not null default now(),
  unique (household_id, position),
  unique (household_id, id)
);
comment on table public.household_people is 'Exatamente dois perfis internos por casal. UUID estável: renomear preserva o histórico.';

-- ---------------------------------------------------------------------------
-- Funções de contexto
-- ---------------------------------------------------------------------------
-- STABLE + security invoker: lê households sob RLS (owner_user_id = auth.uid()).
create or replace function app.current_household_id() returns uuid
language sql stable security invoker set search_path = '' as $$
  select h.id from public.households h where h.owner_user_id = (select auth.uid())
$$;

-- Usada dentro de funções SECURITY DEFINER (RLS não se aplica ao dono): filtra
-- explicitamente por auth.uid() e falha sem sessão/casal.
create or replace function app.require_household() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_hh uuid;
begin
  if v_uid is null then
    raise exception using errcode = 'PT401', message = 'Sessão inválida.';
  end if;
  select h.id into v_hh from public.households h where h.owner_user_id = v_uid;
  if v_hh is null then
    raise exception using errcode = 'PT403', message = 'Conclua o cadastro do casal antes de continuar.';
  end if;
  return v_hh;
end $$;
revoke all on function app.require_household() from public, anon;
grant execute on function app.require_household() to authenticated;
grant execute on function app.current_household_id() to authenticated;

create or replace function app.household_today(p_household uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone h.timezone)::date from public.households h where h.id = p_household
$$;
revoke all on function app.household_today(uuid) from public, anon;
grant execute on function app.household_today(uuid) to authenticated;

create or replace function app.assert_person(p_household uuid, p_person uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_person is null then perform app.raise_invalid('Escolha quem está incluindo.'); end if;
  if not exists (select 1 from public.household_people p where p.id = p_person and p.household_id = p_household) then
    perform app.raise_invalid('Pessoa não pertence a este casal.');
  end if;
end $$;
revoke all on function app.assert_person(uuid, uuid) from public, anon;

create or replace function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger households_touch before update on public.households
  for each row execute function app.touch_updated_at();

-- owner_user_id e is_demo não podem ser alterados pela Data API.
create or replace function app.households_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_user_id is distinct from old.owner_user_id then
    perform app.raise_invalid('O proprietário do casal não pode ser alterado.');
  end if;
  -- is_demo/start_date só mudam por rotina de servidor (chave secreta, sem auth.uid()).
  if auth.uid() is not null and (new.is_demo is distinct from old.is_demo or new.start_date is distinct from old.start_date) then
    perform app.raise_invalid('Campo somente leitura.');
  end if;
  return new;
end $$;
create trigger households_guard before update on public.households
  for each row execute function app.households_guard();

create or replace function app.people_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.household_id is distinct from old.household_id or new.position is distinct from old.position or new.id is distinct from old.id then
    perform app.raise_invalid('Somente o nome do perfil pode ser alterado.');
  end if;
  return new;
end $$;
create trigger people_guard before update on public.household_people
  for each row execute function app.people_guard();

-- ---------------------------------------------------------------------------
-- Organização
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('income', 'expense')),
  icon text not null default 'coin' check (char_length(icon) <= 30),
  essential boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, kind, name)
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('cash', 'investment')),
  subtype text not null check (
    (kind = 'cash' and subtype in ('checking', 'savings', 'wallet', 'other_cash')) or
    (kind = 'investment' and subtype in ('tesouro_selic', 'cdb', 'tesouro_ipca', 'lci_lca', 'tesouro_prefixado', 'fundo', 'acoes', 'other_investment'))
  ),
  institution text check (institution is null or char_length(institution) <= 80),
  indexer text check (indexer is null or char_length(indexer) <= 40),
  liquidity text check (liquidity is null or char_length(liquidity) <= 40),
  maturity_date date,
  archived boolean not null default false,
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, id, kind),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id)
);
comment on table public.accounts is 'Contas disponíveis (cash) e posições de investimento. Saldo = soma de ledger_entries (nunca editável).';

create or replace function app.accounts_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.household_id is distinct from old.household_id or new.kind is distinct from old.kind
     or new.subtype is distinct from old.subtype or new.created_by_person_id is distinct from old.created_by_person_id then
    perform app.raise_invalid('Tipo e proprietário da conta não podem ser alterados.');
  end if;
  return new;
end $$;
create trigger accounts_guard before update on public.accounts
  for each row execute function app.accounts_guard();

create table public.household_holidays (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  name text not null check (char_length(name) between 1 and 80),
  scope text not null check (scope in ('state', 'municipal', 'other')),
  created_at timestamptz not null default now(),
  unique (household_id, date)
);
comment on table public.household_holidays is 'Feriados estaduais/municipais da localidade, informados pelo casal (origem registrada em scope).';

-- ---------------------------------------------------------------------------
-- Idempotência: uma chave por operação; mesma chave + payload diferente = 409.
-- ---------------------------------------------------------------------------
create table public.operation_keys (
  household_id uuid not null references public.households (id) on delete cascade,
  key text not null check (char_length(key) between 8 and 120),
  operation text not null,
  request_hash text not null,
  result jsonb,
  created_at timestamptz not null default now(),
  primary key (household_id, key)
);

-- Retorna o resultado anterior quando a chave já foi usada com o mesmo payload;
-- null quando é a primeira execução (a linha fica reservada nesta transação).
create or replace function app.idem_begin(p_household uuid, p_key text, p_operation text, p_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row public.operation_keys;
begin
  if p_key is null or char_length(p_key) < 8 then
    perform app.raise_invalid('Chave de idempotência ausente.');
  end if;
  begin
    insert into public.operation_keys (household_id, key, operation, request_hash)
    values (p_household, p_key, p_operation, p_hash);
    return null;
  exception when unique_violation then
    -- Outra transação com a mesma chave já terminou (o INSERT esperou por ela).
    select * into v_row from public.operation_keys k where k.household_id = p_household and k.key = p_key;
    if v_row.operation <> p_operation or v_row.request_hash <> p_hash then
      perform app.raise_conflict('Esta chave de operação já foi usada com outros dados.');
    end if;
    return coalesce(v_row.result, '{}'::jsonb) || jsonb_build_object('replayed', true);
  end;
end $$;

create or replace function app.idem_finish(p_household uuid, p_key text, p_result jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  update public.operation_keys set result = p_result where household_id = p_household and key = p_key;
  select p_result;
$$;
revoke all on function app.idem_begin(uuid, text, text, text) from public, anon;
revoke all on function app.idem_finish(uuid, text, jsonb) from public, anon;

-- ---------------------------------------------------------------------------
-- Auditoria (somente inserção por funções/gatilhos)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  auth_user_id uuid,
  person_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_household_idx on public.audit_log (household_id, created_at desc);
comment on table public.audit_log is 'Autoria declarada: person_id é o perfil escolhido; auth_user_id é o login compartilhado. Não prova identidade individual.';

create or replace function app.audit(p_household uuid, p_person uuid, p_action text, p_entity text, p_entity_id uuid, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (household_id, auth_user_id, person_id, action, entity, entity_id, details)
  values (p_household, auth.uid(), p_person, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke all on function app.audit(uuid, uuid, text, text, uuid, jsonb) from public, anon;

-- Gatilho genérico para tabelas de configuração editadas pela Data API.
create or replace function app.audit_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_row jsonb; v_hh uuid;
begin
  v_row := to_jsonb(coalesce(new, old));
  v_hh := (v_row ->> 'household_id')::uuid;
  if tg_table_name = 'households' then v_hh := (v_row ->> 'id')::uuid; end if;
  -- Exclusão em cascata do casal: não há mais onde registrar.
  if not exists (select 1 from public.households h where h.id = v_hh) then return coalesce(new, old); end if;
  insert into public.audit_log (household_id, auth_user_id, action, entity, entity_id, details)
  values (v_hh, auth.uid(), lower(tg_op), tg_table_name, (v_row ->> 'id')::uuid,
          case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else v_row end);
  return coalesce(new, old);
end $$;

create trigger audit_households after update on public.households for each row execute function app.audit_trigger();
create trigger audit_people after update on public.household_people for each row execute function app.audit_trigger();
create trigger audit_categories after insert or update or delete on public.categories for each row execute function app.audit_trigger();
create trigger audit_accounts after update on public.accounts for each row execute function app.audit_trigger();
create trigger audit_holidays after insert or update or delete on public.household_holidays for each row execute function app.audit_trigger();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.households enable row level security;
alter table public.household_people enable row level security;
alter table public.categories enable row level security;
alter table public.accounts enable row level security;
alter table public.household_holidays enable row level security;
alter table public.operation_keys enable row level security;
alter table public.audit_log enable row level security;

-- households: o dono lê e atualiza nome/cidade/UF/preferências. Criação só pelo onboarding.
create policy households_select on public.households for select to authenticated
  using (owner_user_id = (select auth.uid()));
create policy households_update on public.households for update to authenticated
  using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));

create policy people_select on public.household_people for select to authenticated
  using (household_id = (select app.current_household_id()));
create policy people_update on public.household_people for update to authenticated
  using (household_id = (select app.current_household_id())) with check (household_id = (select app.current_household_id()));

create policy categories_all on public.categories for all to authenticated
  using (household_id = (select app.current_household_id())) with check (household_id = (select app.current_household_id()));

-- accounts: leitura e edição de metadados; criação via RPC (gera saldo inicial).
create policy accounts_select on public.accounts for select to authenticated
  using (household_id = (select app.current_household_id()));
create policy accounts_update on public.accounts for update to authenticated
  using (household_id = (select app.current_household_id())) with check (household_id = (select app.current_household_id()));

create policy holidays_all on public.household_holidays for all to authenticated
  using (household_id = (select app.current_household_id())) with check (household_id = (select app.current_household_id()));

create policy audit_select on public.audit_log for select to authenticated
  using (household_id = (select app.current_household_id()));
-- operation_keys: sem políticas (apenas funções).

-- Privilégios de coluna: limita o que a Data API pode atualizar diretamente.
revoke all on public.households, public.household_people, public.categories, public.accounts,
  public.household_holidays, public.operation_keys, public.audit_log from anon;
revoke insert, update, delete on public.households from authenticated;
grant select on public.households to authenticated;
grant update (name, city, state, preferences) on public.households to authenticated;
revoke insert, update, delete on public.household_people from authenticated;
grant select on public.household_people to authenticated;
grant update (name) on public.household_people to authenticated;
revoke insert, update, delete on public.accounts from authenticated;
grant select on public.accounts to authenticated;
grant update (name, institution, indexer, liquidity, maturity_date, archived) on public.accounts to authenticated;
grant select, insert, update, delete on public.categories, public.household_holidays to authenticated;
revoke all on public.operation_keys from authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
grant select on public.audit_log to authenticated;
