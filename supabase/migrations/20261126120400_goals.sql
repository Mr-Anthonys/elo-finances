-- =============================================================================
-- Metas = destinação de recursos existentes, NÃO um terceiro patrimônio.
-- goal_allocations registra quanto de cada conta está reservado para cada meta.
-- Invariante: soma das alocações de uma conta ≤ saldo da conta no momento da
-- alocação (travas de linha impedem usar o mesmo valor livre em duas metas).
-- =============================================================================

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('emergency', 'home', 'car', 'travel', 'debt', 'custom')),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date date not null,
  priority smallint not null default 3 check (priority between 1 and 5),
  reason text check (reason is null or char_length(reason) <= 140),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  debt_balance numeric(14, 2) check (debt_balance is null or debt_balance >= 0),
  debt_rate numeric(7, 4) check (debt_rate is null or debt_rate >= 0),
  debt_rate_unit text check (debt_rate_unit is null or debt_rate_unit in ('monthly', 'yearly')),
  debt_term_months smallint check (debt_term_months is null or debt_term_months between 1 and 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (debt_rate is null or debt_rate_unit is not null)
);
create trigger goals_touch before update on public.goals for each row execute function app.touch_updated_at();
create trigger audit_goals after insert or update on public.goals for each row execute function app.audit_trigger();

create table public.goal_allocations (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  goal_id uuid not null,
  account_id uuid not null,
  amount numeric(14, 2) not null check (amount <> 0),
  kind text not null check (kind in ('new_money', 'existing', 'release', 'reversal')),
  allocation_date date not null,
  event_id uuid,
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (household_id, goal_id) references public.goals (household_id, id),
  foreign key (household_id, account_id) references public.accounts (household_id, id),
  foreign key (household_id, event_id) references public.financial_events (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id)
);
create index goal_allocations_goal_idx on public.goal_allocations (goal_id);
create index goal_allocations_account_idx on public.goal_allocations (account_id);

alter table public.financial_events
  add constraint financial_events_goal_fk foreign key (household_id, goal_id) references public.goals (household_id, id);

alter table public.goals enable row level security;
alter table public.goal_allocations enable row level security;
-- Metadados da meta: edição direta permitida (sem DELETE: arquivar preserva o histórico).
create policy goals_select on public.goals for select to authenticated using (household_id = (select app.current_household_id()));
create policy goals_insert on public.goals for insert to authenticated with check (household_id = (select app.current_household_id()));
create policy goals_update on public.goals for update to authenticated
  using (household_id = (select app.current_household_id())) with check (household_id = (select app.current_household_id()));
create policy goal_alloc_select on public.goal_allocations for select to authenticated using (household_id = (select app.current_household_id()));
revoke all on public.goals, public.goal_allocations from anon;
revoke delete on public.goals from authenticated;
grant select, insert, update on public.goals to authenticated;
revoke insert, update, delete on public.goal_allocations from authenticated;
grant select on public.goal_allocations to authenticated;

-- Agora que as alocações existem, a função real substitui o stub do livro-razão.
create or replace function app.account_allocated(p_account uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(a.amount), 0)::numeric(14, 2) from public.goal_allocations a where a.account_id = p_account
$$;

create or replace function app.goal_allocated(p_goal uuid, p_account uuid default null) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(a.amount), 0)::numeric(14, 2) from public.goal_allocations a
  where a.goal_id = p_goal and (p_account is null or a.account_id = p_account)
$$;
revoke all on function app.goal_allocated(uuid, uuid) from public, anon;

-- "Guardar": new_money = aporte do disponível + alocação (mesma transação);
-- existing = só aloca valor livre já investido; release = libera.
create or replace function public.allocate_goal(p_goal uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_goal public.goals;
  v_mode text := p ->> 'mode';
  v_amount numeric := (p ->> 'amount')::numeric;
  v_date date := (p ->> 'date')::date;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_account uuid;
  v_event uuid;
  v_free numeric;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'allocate_goal', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_amount is null or v_amount <= 0 then perform app.raise_invalid('Informe um valor maior que zero.'); end if;
  select * into v_goal from public.goals g where g.id = p_goal and g.household_id = v_hh for update;
  if v_goal.id is null then perform app.raise_not_found('Plano não encontrado.'); end if;
  if v_goal.status = 'archived' then perform app.raise_conflict('Plano arquivado.'); end if;

  if v_mode = 'new_money' then
    v_account := (p ->> 'toAccountId')::uuid;
    v_event := app.post_event(v_hh, 'contribution', 'Plano · ' || v_goal.name, v_amount, v_date,
      (p ->> 'fromAccountId')::uuid, v_account, v_person, null, 'shared', null, null,
      jsonb_build_object('source', 'goal'), null, null, v_goal.id);
    insert into public.goal_allocations (household_id, goal_id, account_id, amount, kind, allocation_date, event_id, created_by_person_id)
    values (v_hh, v_goal.id, v_account, v_amount, 'new_money', v_date, v_event, v_person);
  elsif v_mode = 'existing' then
    v_account := (p ->> 'accountId')::uuid;
    perform app.lock_account(v_hh, v_account);
    v_free := least(app.account_balance(v_account), app.account_min_balance_from(v_account, v_date)) - app.account_allocated(v_account);
    if v_amount > v_free then
      perform app.raise_conflict('Valor livre insuficiente nesta conta: ' || to_char(greatest(v_free, 0), 'FM999G999G990D00') || ' disponível para alocar.');
    end if;
    insert into public.goal_allocations (household_id, goal_id, account_id, amount, kind, allocation_date, created_by_person_id)
    values (v_hh, v_goal.id, v_account, v_amount, 'existing', v_date, v_person);
  elsif v_mode = 'release' then
    v_account := (p ->> 'accountId')::uuid;
    perform app.lock_account(v_hh, v_account);
    if v_amount > app.goal_allocated(v_goal.id, v_account) then
      perform app.raise_conflict('O valor é maior que o reservado neste plano para esta conta.');
    end if;
    insert into public.goal_allocations (household_id, goal_id, account_id, amount, kind, allocation_date, created_by_person_id)
    values (v_hh, v_goal.id, v_account, -v_amount, 'release', v_date, v_person);
  else
    perform app.raise_invalid('Modalidade inválida.');
  end if;

  perform app.audit(v_hh, v_person, v_mode, 'goal_allocation', v_goal.id, jsonb_build_object('amount', v_amount::text, 'account', v_account));
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object(
    'goalId', v_goal.id, 'eventId', v_event, 'allocated', app.goal_allocated(v_goal.id)::text));
end $$;
revoke all on function public.allocate_goal(uuid, jsonb, text, text) from public, anon;
grant execute on function public.allocate_goal(uuid, jsonb, text, text) to authenticated;

-- Estorno de um aporte de meta desfaz também a alocação correspondente.
create or replace function app.after_reverse_goals(p_household uuid, p_event uuid, p_reversal uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.goal_allocations (household_id, goal_id, account_id, amount, kind, allocation_date, event_id, created_by_person_id)
  select a.household_id, a.goal_id, a.account_id, -a.amount, 'reversal', a.allocation_date, p_reversal,
         (select e.created_by_person_id from public.financial_events e where e.id = p_reversal)
  from public.goal_allocations a
  where a.household_id = p_household and a.event_id = p_event;
end $$;
revoke all on function app.after_reverse_goals(uuid, uuid, uuid) from public, anon;

-- Gancho final de estorno: contas fixas, folha e metas, na mesma transação.
create or replace function app.after_reverse(p_household uuid, p_event uuid, p_reversal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_acc record;
begin
  perform app.after_reverse_bills(p_household, p_event);
  perform app.after_reverse_payroll(p_household, p_event);
  perform app.after_reverse_goals(p_household, p_event, p_reversal);
  -- investimento com alocação maior que o saldo após estorno: bloqueia (libere antes)
  for v_acc in
    select distinct l.account_id from public.ledger_entries l join public.accounts a on a.id = l.account_id
    where l.event_id = p_event and a.kind = 'investment'
  loop
    if app.account_balance(v_acc.account_id) < app.account_allocated(v_acc.account_id) then
      perform app.raise_conflict('O estorno deixaria metas sem cobertura nesta conta. Libere a reserva do plano antes.');
    end if;
  end loop;
end $$;
