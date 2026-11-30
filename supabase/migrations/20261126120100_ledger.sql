-- =============================================================================
-- Livro-razão: eventos financeiros + lançamentos nas contas.
-- Cada operação = 1 evento com N lançamentos. O saldo de uma conta é SEMPRE a
-- soma dos seus lançamentos até a data de corte; não existe saldo editável.
--
--  kind            | lançamentos                         | orçamento
--  opening_balance | +conta                              | —
--  income          | +conta disponível                   | receita
--  expense         | −conta disponível                   | despesa
--  transfer        | −origem +destino (mesmo tipo)       | —
--  contribution    | −disponível +investimento           | — (não é despesa)
--  redemption      | −investimento +disponível           | — (não é receita)
--  valuation       | ±investimento (delta de mercado)    | — (não é caixa)
--  reversal        | espelho negativo do evento estornado| anula o original
-- =============================================================================

create table public.financial_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('opening_balance', 'income', 'expense', 'transfer', 'contribution', 'redemption', 'valuation', 'reversal')),
  description text not null check (char_length(description) between 1 and 120),
  amount numeric(14, 2) not null check (amount >= 0 and amount <= 999999999.99),
  event_date date not null,
  competence date check (competence is null or extract(day from competence) = 1),
  category_id uuid,
  scope text not null default 'shared' check (scope in ('shared', 'personal')),
  account_id uuid not null,
  counter_account_id uuid,
  created_by_person_id uuid not null,
  beneficiary_person_id uuid,
  status text not null default 'confirmed' check (status in ('confirmed', 'reversed')),
  reversal_of uuid unique,
  reversal_reason text check (reversal_reason is null or char_length(reversal_reason) <= 140),
  reversed_at timestamptz,
  bill_occurrence_id uuid,
  payroll_id uuid,
  goal_id uuid,
  details jsonb not null default '{}'::jsonb,
  auth_user_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, account_id) references public.accounts (household_id, id),
  foreign key (household_id, counter_account_id) references public.accounts (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id),
  foreign key (household_id, beneficiary_person_id) references public.household_people (household_id, id),
  foreign key (household_id, reversal_of) references public.financial_events (household_id, id),
  check (kind <> 'reversal' or reversal_of is not null),
  check (kind = 'reversal' or (kind in ('transfer', 'contribution', 'redemption')) = (counter_account_id is not null)),
  check (kind = 'valuation' or kind = 'opening_balance' or kind = 'reversal' or amount > 0)
);
create index financial_events_hh_date_idx on public.financial_events (household_id, event_date);
create index financial_events_hh_kind_idx on public.financial_events (household_id, kind, status);
comment on column public.financial_events.created_by_person_id is 'Quem incluiu (declarado no login compartilhado).';
comment on column public.financial_events.beneficiary_person_id is 'Beneficiário/dono (ex.: dono do salário). Diferente de quem incluiu.';

create table public.ledger_entries (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  event_id uuid not null,
  account_id uuid not null,
  amount numeric(14, 2) not null check (amount <> 0),
  entry_date date not null,
  foreign key (household_id, event_id) references public.financial_events (household_id, id) on delete cascade,
  foreign key (household_id, account_id) references public.accounts (household_id, id)
);
create index ledger_entries_account_date_idx on public.ledger_entries (account_id, entry_date);
create index ledger_entries_event_idx on public.ledger_entries (event_id);

alter table public.financial_events enable row level security;
alter table public.ledger_entries enable row level security;
create policy events_select on public.financial_events for select to authenticated
  using (household_id = (select app.current_household_id()));
create policy entries_select on public.ledger_entries for select to authenticated
  using (household_id = (select app.current_household_id()));
revoke all on public.financial_events, public.ledger_entries from anon;
revoke insert, update, delete on public.financial_events, public.ledger_entries from authenticated;
grant select on public.financial_events, public.ledger_entries to authenticated;

-- ---------------------------------------------------------------------------
-- Saldos
-- ---------------------------------------------------------------------------
create or replace function app.account_balance(p_account uuid, p_as_of date default null) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.amount), 0)::numeric(14, 2) from public.ledger_entries l
  where l.account_id = p_account and (p_as_of is null or l.entry_date <= p_as_of)
$$;

-- Menor saldo da conta a partir de uma data (inclusive), considerando lançamentos futuros.
create or replace function app.account_min_balance_from(p_account uuid, p_from date) returns numeric
language sql stable security definer set search_path = '' as $$
  with days as (
    select l.entry_date d, sum(l.amount) s from public.ledger_entries l where l.account_id = p_account group by l.entry_date
  ), running as (
    select d, sum(s) over (order by d) bal from days
  )
  select least(
    app.account_balance(p_account, p_from),
    coalesce((select min(bal) from running where d >= p_from), app.account_balance(p_account, p_from))
  )
$$;
revoke all on function app.account_balance(uuid, date), app.account_min_balance_from(uuid, date) from public, anon;

-- Trava a conta (serializa operações concorrentes) e devolve o tipo.
create or replace function app.lock_account(p_household uuid, p_account uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_archived boolean;
begin
  select a.kind, a.archived into v_kind, v_archived from public.accounts a
  where a.id = p_account and a.household_id = p_household for update;
  if v_kind is null then perform app.raise_not_found('Conta não encontrada.'); end if;
  if v_archived then perform app.raise_invalid('Esta conta está arquivada.'); end if;
  return v_kind;
end $$;
revoke all on function app.lock_account(uuid, uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- Postagem de um evento (interna). Valida tipos de conta e grava lançamentos.
-- ---------------------------------------------------------------------------
create or replace function app.post_event(
  p_household uuid, p_kind text, p_description text, p_amount numeric, p_date date,
  p_account uuid, p_counter uuid, p_person uuid,
  p_category uuid default null, p_scope text default 'shared', p_competence date default null,
  p_beneficiary uuid default null, p_details jsonb default '{}'::jsonb,
  p_bill_occurrence uuid default null, p_payroll uuid default null, p_goal uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_kind_a text;
  v_kind_b text;
  v_cat_kind text;
  v_delta numeric;
begin
  perform app.assert_person(p_household, p_person);
  if p_beneficiary is not null then perform app.assert_person(p_household, p_beneficiary); end if;
  if p_date is null then perform app.raise_invalid('Informe uma data válida.'); end if;
  if p_kind not in ('valuation', 'opening_balance') and (p_amount is null or p_amount <= 0) then
    perform app.raise_invalid('Informe um valor maior que zero.');
  end if;
  if p_amount <> round(p_amount, 2) then perform app.raise_invalid('Use no máximo 2 casas decimais.'); end if;

  v_kind_a := app.lock_account(p_household, p_account);
  if p_counter is not null then
    if p_counter = p_account then perform app.raise_invalid('Escolha contas diferentes.'); end if;
    v_kind_b := app.lock_account(p_household, p_counter);
  end if;

  if p_kind in ('income', 'expense') and v_kind_a <> 'cash' then
    perform app.raise_invalid('Receitas e despesas usam uma conta disponível.');
  elsif p_kind = 'contribution' and not (v_kind_a = 'cash' and v_kind_b = 'investment') then
    perform app.raise_invalid('Aporte: origem disponível e destino investimento.');
  elsif p_kind = 'redemption' and not (v_kind_a = 'investment' and v_kind_b = 'cash') then
    perform app.raise_invalid('Resgate: origem investimento e destino disponível.');
  elsif p_kind = 'transfer' and v_kind_a <> v_kind_b then
    perform app.raise_invalid('Transferência entre contas do mesmo tipo.');
  elsif p_kind = 'valuation' and v_kind_a <> 'investment' then
    perform app.raise_invalid('Reavaliação apenas para investimentos.');
  end if;

  if p_category is not null then
    select c.kind into v_cat_kind from public.categories c where c.id = p_category and c.household_id = p_household;
    if v_cat_kind is null then perform app.raise_invalid('Categoria não pertence a este casal.'); end if;
    if p_kind in ('income', 'expense') and v_cat_kind <> p_kind then
      perform app.raise_invalid('Categoria incompatível com o tipo do lançamento.');
    end if;
  end if;

  insert into public.financial_events (
    household_id, kind, description, amount, event_date, competence, category_id, scope,
    account_id, counter_account_id, created_by_person_id, beneficiary_person_id, details,
    bill_occurrence_id, payroll_id, goal_id
  ) values (
    p_household, p_kind, p_description, abs(p_amount), p_date, p_competence, p_category, coalesce(p_scope, 'shared'),
    p_account, p_counter, p_person, p_beneficiary, coalesce(p_details, '{}'::jsonb),
    p_bill_occurrence, p_payroll, p_goal
  ) returning id into v_id;

  if p_kind in ('opening_balance', 'income') then
    if p_amount <> 0 then
      insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values (p_household, v_id, p_account, p_amount, p_date);
    end if;
  elsif p_kind = 'expense' then
    insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values (p_household, v_id, p_account, -p_amount, p_date);
  elsif p_kind in ('transfer', 'contribution', 'redemption') then
    insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values
      (p_household, v_id, p_account, -p_amount, p_date),
      (p_household, v_id, p_counter, p_amount, p_date);
  elsif p_kind = 'valuation' then
    v_delta := (p_details ->> 'delta')::numeric;
    if v_delta is not null and v_delta <> 0 then
      insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values (p_household, v_id, p_account, v_delta, p_date);
    end if;
  end if;

  -- Aporte/resgate/transferência não podem gastar o mesmo saldo duas vezes:
  -- a conta de origem não pode ficar negativa em nenhuma data a partir da operação.
  if p_kind in ('transfer', 'contribution', 'redemption') and app.account_min_balance_from(p_account, p_date) < 0 then
    perform app.raise_conflict('Saldo insuficiente na conta de origem na data escolhida.');
  end if;

  perform app.audit(p_household, p_person, 'create', 'financial_event', v_id,
    jsonb_build_object('kind', p_kind, 'date', p_date, 'account', p_account, 'counter', p_counter));
  return v_id;
end $$;
revoke all on function app.post_event(uuid, text, text, numeric, date, uuid, uuid, uuid, uuid, text, date, uuid, jsonb, uuid, uuid, uuid) from public, anon;

-- Valor alocado em metas para uma conta (ver migração de metas).
create or replace function app.account_allocated(p_account uuid) returns numeric
language sql stable security definer set search_path = '' as $$ select 0::numeric $$;

-- Retirada de investimento não pode usar dinheiro reservado para metas.
create or replace function app.assert_unallocated(p_account uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if app.account_balance(p_account) < app.account_allocated(p_account) then
    perform app.raise_conflict('Parte deste valor está reservada para metas. Libere a reserva do plano antes.');
  end if;
end $$;
revoke all on function app.account_allocated(uuid), app.assert_unallocated(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- RPC: criar lançamento (receita, despesa, transferência, aporte, resgate)
-- ---------------------------------------------------------------------------
create or replace function public.create_transaction(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_kind text := p ->> 'kind';
  v_from_kind text;
  v_to_kind text;
  v_id uuid;
  v_balance numeric;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'create_transaction', p_request_hash);
  if v_prev is not null then return v_prev; end if;

  if v_kind in ('income', 'expense') then
    v_id := app.post_event(
      v_hh, v_kind, btrim(p ->> 'description'), (p ->> 'amount')::numeric, (p ->> 'date')::date,
      (p ->> 'accountId')::uuid, null, (p ->> 'createdByPersonId')::uuid,
      (p ->> 'categoryId')::uuid, coalesce(p ->> 'scope', 'shared'),
      case when p ->> 'competence' is not null then ((p ->> 'competence') || '-01')::date end,
      (p ->> 'beneficiaryPersonId')::uuid
    );
    v_balance := app.account_balance((p ->> 'accountId')::uuid);
  elsif v_kind = 'transfer' then
    select a.kind into v_from_kind from public.accounts a where a.id = (p ->> 'fromAccountId')::uuid and a.household_id = v_hh;
    select a.kind into v_to_kind from public.accounts a where a.id = (p ->> 'toAccountId')::uuid and a.household_id = v_hh;
    if v_from_kind is null or v_to_kind is null then perform app.raise_not_found('Conta não encontrada.'); end if;
    v_kind := case
      when v_from_kind = 'cash' and v_to_kind = 'investment' then 'contribution'
      when v_from_kind = 'investment' and v_to_kind = 'cash' then 'redemption'
      else 'transfer' end;
    v_id := app.post_event(
      v_hh, v_kind, btrim(p ->> 'description'), (p ->> 'amount')::numeric, (p ->> 'date')::date,
      (p ->> 'fromAccountId')::uuid, (p ->> 'toAccountId')::uuid, (p ->> 'createdByPersonId')::uuid
    );
    if v_from_kind = 'investment' then perform app.assert_unallocated((p ->> 'fromAccountId')::uuid); end if;
    v_balance := app.account_balance((p ->> 'fromAccountId')::uuid);
  else
    perform app.raise_invalid('Tipo de lançamento inválido.');
  end if;

  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object(
    'id', v_id, 'kind', v_kind,
    'negativeBalance', v_balance < 0,
    'accountBalance', v_balance::text
  ));
end $$;

-- ---------------------------------------------------------------------------
-- RPC: estornar (cancelamento auditável). O estorno espelha os lançamentos na
-- MESMA data do original, então saldos históricos e totais ficam coerentes.
-- ---------------------------------------------------------------------------
create or replace function app.reverse_event_internal(p_household uuid, p_event uuid, p_person uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ev public.financial_events;
  v_rev uuid;
  v_acc record;
begin
  perform app.assert_person(p_household, p_person);
  select * into v_ev from public.financial_events e where e.id = p_event and e.household_id = p_household for update;
  if v_ev.id is null then perform app.raise_not_found('Lançamento não encontrado.'); end if;
  if v_ev.kind = 'reversal' then perform app.raise_invalid('Um estorno não pode ser estornado.'); end if;
  if v_ev.status = 'reversed' then perform app.raise_conflict('Este lançamento já foi estornado.'); end if;

  -- trava as contas envolvidas
  perform app.lock_account(p_household, v_ev.account_id);
  if v_ev.counter_account_id is not null then perform app.lock_account(p_household, v_ev.counter_account_id); end if;

  insert into public.financial_events (
    household_id, kind, description, amount, event_date, competence, category_id, scope,
    account_id, counter_account_id, created_by_person_id, reversal_of, reversal_reason, details
  ) values (
    p_household, 'reversal', left('Estorno · ' || v_ev.description, 120), v_ev.amount, v_ev.event_date, v_ev.competence, v_ev.category_id, v_ev.scope,
    v_ev.account_id, v_ev.counter_account_id, p_person, v_ev.id, p_reason, jsonb_build_object('originalKind', v_ev.kind)
  ) returning id into v_rev;

  insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date)
  select p_household, v_rev, l.account_id, -l.amount, l.entry_date from public.ledger_entries l where l.event_id = v_ev.id;

  update public.financial_events set status = 'reversed', reversed_at = now(), reversal_reason = p_reason
  where id = v_ev.id;

  -- Investimentos não podem ficar negativos (ex.: aporte já resgatado).
  for v_acc in
    select a.id from public.accounts a where a.household_id = p_household and a.kind = 'investment'
      and a.id in (v_ev.account_id, v_ev.counter_account_id)
  loop
    if app.account_min_balance_from(v_acc.id, v_ev.event_date) < 0 then
      perform app.raise_conflict('O estorno deixaria o investimento negativo. Estorne antes o resgate correspondente.');
    end if;
  end loop;
  perform app.audit(p_household, p_person, 'reverse', 'financial_event', v_ev.id, jsonb_build_object('reversal', v_rev, 'reason', p_reason));
  return v_rev;
end $$;
revoke all on function app.reverse_event_internal(uuid, uuid, uuid, text) from public, anon;

-- Gancho para efeitos vinculados (contas fixas, folha, metas) — redefinido nas migrações seguintes.
create or replace function app.after_reverse(p_household uuid, p_event uuid, p_reversal uuid) returns void
language plpgsql security definer set search_path = '' as $$ begin return; end $$;
revoke all on function app.after_reverse(uuid, uuid, uuid) from public, anon;

create or replace function public.reverse_transaction(p_id uuid, p_person uuid, p_reason text, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_hh uuid := app.require_household(); v_prev jsonb; v_rev uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'reverse_transaction', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then perform app.raise_invalid('Informe o motivo do estorno.'); end if;
  v_rev := app.reverse_event_internal(v_hh, p_id, p_person, btrim(p_reason));
  perform app.after_reverse(v_hh, p_id, v_rev);
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', p_id, 'reversalId', v_rev));
end $$;

-- ---------------------------------------------------------------------------
-- RPC: editar. Campos descritivos mudam no próprio evento (com auditoria);
-- mudanças financeiras (valor, data, conta, competência) = estorno + novo evento.
-- ---------------------------------------------------------------------------
create or replace function public.update_transaction(p_id uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_ev public.financial_events;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_financial boolean;
  v_new uuid;
  v_rev uuid;
  v_cat_kind text;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'update_transaction', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);

  select * into v_ev from public.financial_events e where e.id = p_id and e.household_id = v_hh for update;
  if v_ev.id is null then perform app.raise_not_found('Lançamento não encontrado.'); end if;
  if v_ev.status <> 'confirmed' or v_ev.kind = 'reversal' then perform app.raise_conflict('Lançamento estornado não pode ser editado.'); end if;

  v_financial := (p ? 'amount' and (p ->> 'amount')::numeric is distinct from v_ev.amount)
    or (p ? 'date' and (p ->> 'date')::date is distinct from v_ev.event_date)
    or (p ? 'accountId' and (p ->> 'accountId')::uuid is distinct from v_ev.account_id)
    or (p ? 'competence' and (case when p ->> 'competence' is null then null else ((p ->> 'competence') || '-01')::date end) is distinct from v_ev.competence);

  if p ? 'categoryId' and p ->> 'categoryId' is not null then
    select c.kind into v_cat_kind from public.categories c where c.id = (p ->> 'categoryId')::uuid and c.household_id = v_hh;
    if v_cat_kind is null then perform app.raise_invalid('Categoria não pertence a este casal.'); end if;
    if v_ev.kind in ('income', 'expense') and v_cat_kind <> v_ev.kind then perform app.raise_invalid('Categoria incompatível com o tipo do lançamento.'); end if;
  end if;
  if p ->> 'beneficiaryPersonId' is not null then perform app.assert_person(v_hh, (p ->> 'beneficiaryPersonId')::uuid); end if;

  if not v_financial then
    update public.financial_events set
      description = coalesce(btrim(p ->> 'description'), description),
      category_id = case when p ? 'categoryId' then (p ->> 'categoryId')::uuid else category_id end,
      scope = coalesce(p ->> 'scope', scope),
      beneficiary_person_id = case when p ? 'beneficiaryPersonId' then (p ->> 'beneficiaryPersonId')::uuid else beneficiary_person_id end
    where id = v_ev.id;
    perform app.audit(v_hh, v_person, 'update', 'financial_event', v_ev.id, p - 'createdByPersonId');
    return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_ev.id, 'replaced', false));
  end if;

  if v_ev.kind not in ('income', 'expense', 'transfer', 'contribution', 'redemption')
     or v_ev.bill_occurrence_id is not null or v_ev.payroll_id is not null or v_ev.goal_id is not null then
    perform app.raise_conflict('Este lançamento está vinculado a outro registro. Estorne-o e registre novamente pela tela de origem.');
  end if;

  v_rev := app.reverse_event_internal(v_hh, v_ev.id, v_person, 'Editado');
  v_new := app.post_event(
    v_hh, v_ev.kind,
    coalesce(btrim(p ->> 'description'), v_ev.description),
    coalesce((p ->> 'amount')::numeric, v_ev.amount),
    coalesce((p ->> 'date')::date, v_ev.event_date),
    coalesce((p ->> 'accountId')::uuid, v_ev.account_id),
    v_ev.counter_account_id,
    v_person,
    case when p ? 'categoryId' then (p ->> 'categoryId')::uuid else v_ev.category_id end,
    coalesce(p ->> 'scope', v_ev.scope),
    case when p ? 'competence' then (case when p ->> 'competence' is null then null else ((p ->> 'competence') || '-01')::date end) else v_ev.competence end,
    case when p ? 'beneficiaryPersonId' then (p ->> 'beneficiaryPersonId')::uuid else v_ev.beneficiary_person_id end,
    jsonb_build_object('replaces', v_ev.id)
  );
  if v_ev.kind in ('transfer', 'redemption') and (select a.kind from public.accounts a where a.id = v_ev.account_id) = 'investment' then
    perform app.assert_unallocated(v_ev.account_id);
  end if;
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_new, 'replaced', true, 'previousId', v_ev.id, 'reversalId', v_rev));
end $$;

-- ---------------------------------------------------------------------------
-- RPC: nova conta (com saldo inicial datado e rastreável)
-- ---------------------------------------------------------------------------
create or replace function public.create_account(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_id uuid;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_opening numeric := coalesce((p ->> 'openingBalance')::numeric, 0);
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'create_account', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_opening < 0 then perform app.raise_invalid('O saldo inicial não pode ser negativo.'); end if;

  insert into public.accounts (household_id, name, kind, subtype, institution, indexer, liquidity, maturity_date, created_by_person_id)
  values (v_hh, btrim(p ->> 'name'), p ->> 'kind', p ->> 'subtype', p ->> 'institution', p ->> 'indexer', p ->> 'liquidity',
          (p ->> 'maturityDate')::date, v_person)
  returning id into v_id;

  if v_opening > 0 then
    perform app.post_event(v_hh, 'opening_balance', 'Saldo inicial · ' || btrim(p ->> 'name'), v_opening, (p ->> 'openingDate')::date,
      v_id, null, v_person, null, 'shared', null, null, jsonb_build_object('source', 'manual'));
  end if;
  perform app.audit(v_hh, v_person, 'create', 'account', v_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id));
end $$;

-- ---------------------------------------------------------------------------
-- RPC: atualização manual do valor de mercado (histórico preservado)
-- ---------------------------------------------------------------------------
create or replace function public.record_valuation(p_account uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_date date := (p ->> 'date')::date;
  v_value numeric := (p ->> 'marketValue')::numeric;
  v_current numeric;
  v_delta numeric;
  v_id uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'record_valuation', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  if v_value is null or v_value < 0 then perform app.raise_invalid('Informe o valor atual do investimento.'); end if;
  if app.lock_account(v_hh, p_account) <> 'investment' then perform app.raise_invalid('Reavaliação apenas para investimentos.'); end if;
  if v_date > app.household_today(v_hh) then perform app.raise_invalid('A reavaliação não pode ter data futura.'); end if;

  v_current := app.account_balance(p_account, v_date);
  v_delta := v_value - v_current;
  v_id := app.post_event(v_hh, 'valuation', coalesce(nullif(btrim(p ->> 'note'), ''), 'Atualização do valor de mercado'),
    abs(v_delta), v_date, p_account, null, (p ->> 'createdByPersonId')::uuid, null, 'shared', null, null,
    jsonb_build_object('marketValue', v_value::text, 'previousValue', v_current::text, 'delta', v_delta::text, 'source', 'manual'));
  if app.account_min_balance_from(p_account, v_date) < 0 then
    perform app.raise_conflict('Existem resgates posteriores maiores que o novo valor. Revise a data ou o valor.');
  end if;
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id, 'delta', v_delta::text));
end $$;

revoke all on function public.create_transaction(jsonb, text, text), public.reverse_transaction(uuid, uuid, text, text, text),
  public.update_transaction(uuid, jsonb, text, text), public.create_account(jsonb, text, text),
  public.record_valuation(uuid, jsonb, text, text) from public, anon;
grant execute on function public.create_transaction(jsonb, text, text), public.reverse_transaction(uuid, uuid, text, text, text),
  public.update_transaction(uuid, jsonb, text, text), public.create_account(jsonb, text, text),
  public.record_valuation(uuid, jsonb, text, text) to authenticated;
