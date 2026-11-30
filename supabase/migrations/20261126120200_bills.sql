-- =============================================================================
-- Contas fixas: regra mensal + uma ocorrência por competência.
-- Ocorrências são geradas sob demanda e de forma idempotente (unique por regra
-- e competência). Pagar uma ocorrência cria UMA despesa (evento) de forma atômica.
-- =============================================================================

create table public.bill_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 60),
  category_id uuid,
  expected_amount numeric(14, 2) not null check (expected_amount > 0),
  due_day smallint not null check (due_day between 1 and 31),
  responsible_person_id uuid not null,
  preferred_account_id uuid,
  start_month date not null check (extract(day from start_month) = 1),
  end_month date check (end_month is null or extract(day from end_month) = 1),
  paused boolean not null default false,
  paused_from date,
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (end_month is null or end_month >= start_month),
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, responsible_person_id) references public.household_people (household_id, id),
  foreign key (household_id, preferred_account_id) references public.accounts (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id)
);

create table public.bill_occurrences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  rule_id uuid not null,
  competence date not null check (extract(day from competence) = 1),
  description text not null,
  category_id uuid,
  responsible_person_id uuid not null,
  due_date date not null,
  expected_amount numeric(14, 2) not null check (expected_amount > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'canceled')),
  cancel_reason text,
  paid_amount numeric(14, 2) check (paid_amount is null or paid_amount > 0),
  paid_date date,
  payment_event_id uuid,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (rule_id, competence),
  check ((status = 'paid') = (payment_event_id is not null)),
  foreign key (household_id, rule_id) references public.bill_rules (household_id, id) on delete cascade,
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, responsible_person_id) references public.household_people (household_id, id),
  foreign key (household_id, payment_event_id) references public.financial_events (household_id, id)
);
create index bill_occurrences_hh_comp_idx on public.bill_occurrences (household_id, competence);
create index bill_occurrences_hh_due_idx on public.bill_occurrences (household_id, due_date) where status = 'pending';

alter table public.financial_events
  add constraint financial_events_bill_fk foreign key (household_id, bill_occurrence_id)
  references public.bill_occurrences (household_id, id);

alter table public.bill_rules enable row level security;
alter table public.bill_occurrences enable row level security;
create policy bill_rules_select on public.bill_rules for select to authenticated using (household_id = (select app.current_household_id()));
create policy bill_occ_select on public.bill_occurrences for select to authenticated using (household_id = (select app.current_household_id()));
revoke all on public.bill_rules, public.bill_occurrences from anon;
revoke insert, update, delete on public.bill_rules, public.bill_occurrences from authenticated;
grant select on public.bill_rules, public.bill_occurrences to authenticated;

-- Vencimento no dia escolhido, ajustado ao último dia do mês (29/30/31).
-- Não move por feriado: nenhuma regra explícita do compromisso foi informada.
create or replace function app.bill_due_date(p_competence date, p_day int) returns date
language sql immutable set search_path = '' as $$
  select (p_competence + (least(p_day, extract(day from (p_competence + interval '1 month' - interval '1 day'))::int) - 1))::date
$$;

-- Gera (idempotente) as ocorrências de um intervalo de competências.
create or replace function app.ensure_occurrences(p_household uuid, p_from date, p_to date) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if p_to < p_from or p_to > p_from + interval '36 months' then perform app.raise_invalid('Intervalo de meses inválido.'); end if;
  insert into public.bill_occurrences (household_id, rule_id, competence, description, category_id, responsible_person_id, due_date, expected_amount)
  select r.household_id, r.id, m::date, r.description, r.category_id, r.responsible_person_id,
         app.bill_due_date(m::date, r.due_day), r.expected_amount
  from public.bill_rules r
  cross join generate_series(date_trunc('month', p_from)::date, date_trunc('month', p_to)::date, interval '1 month') m
  where r.household_id = p_household
    and m::date >= r.start_month
    and (r.end_month is null or m::date <= r.end_month)
    and not (r.paused and m::date >= coalesce(r.paused_from, r.start_month))
  on conflict (rule_id, competence) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function app.ensure_occurrences(uuid, date, date) from public, anon;

create or replace function public.ensure_bill_occurrences(p_from date, p_to date) returns int
language plpgsql security definer set search_path = '' as $$
begin
  return app.ensure_occurrences(app.require_household(), p_from, p_to);
end $$;

create or replace function public.create_bill_rule(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_id uuid;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_cat_kind text;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'create_bill_rule', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  perform app.assert_person(v_hh, (p ->> 'responsiblePersonId')::uuid);
  if p ->> 'categoryId' is not null then
    select c.kind into v_cat_kind from public.categories c where c.id = (p ->> 'categoryId')::uuid and c.household_id = v_hh;
    if v_cat_kind is distinct from 'expense' then perform app.raise_invalid('Escolha uma categoria de despesa deste casal.'); end if;
  end if;

  insert into public.bill_rules (household_id, description, category_id, expected_amount, due_day, responsible_person_id,
    preferred_account_id, start_month, end_month, created_by_person_id)
  values (v_hh, btrim(p ->> 'description'), (p ->> 'categoryId')::uuid, (p ->> 'expectedAmount')::numeric, (p ->> 'dueDay')::int,
    (p ->> 'responsiblePersonId')::uuid, (p ->> 'preferredAccountId')::uuid, ((p ->> 'startMonth') || '-01')::date,
    case when p ->> 'endMonth' is null then null else ((p ->> 'endMonth') || '-01')::date end, v_person)
  returning id into v_id;

  perform app.audit(v_hh, v_person, 'create', 'bill_rule', v_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id));
end $$;

-- Editar a regra: vale para ocorrências PENDENTES a partir de applyFrom.
-- Ocorrências pagas e meses anteriores nunca são reescritos.
create or replace function public.update_bill_rule(p_id uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_rule public.bill_rules;
  v_from date := ((p ->> 'applyFrom') || '-01')::date;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_updated int;
  v_old_paused boolean;
  v_old_paused_from date;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'update_bill_rule', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  select * into v_rule from public.bill_rules r where r.id = p_id and r.household_id = v_hh for update;
  if v_rule.id is null then perform app.raise_not_found('Conta fixa não encontrada.'); end if;
  v_old_paused := v_rule.paused;
  v_old_paused_from := v_rule.paused_from;
  if p ? 'responsiblePersonId' then perform app.assert_person(v_hh, (p ->> 'responsiblePersonId')::uuid); end if;
  if p ->> 'categoryId' is not null and not exists (
    select 1 from public.categories c where c.id = (p ->> 'categoryId')::uuid and c.household_id = v_hh and c.kind = 'expense') then
    perform app.raise_invalid('Escolha uma categoria de despesa deste casal.');
  end if;

  update public.bill_rules set
    description = coalesce(btrim(p ->> 'description'), description),
    category_id = case when p ? 'categoryId' then (p ->> 'categoryId')::uuid else category_id end,
    expected_amount = coalesce((p ->> 'expectedAmount')::numeric, expected_amount),
    due_day = coalesce((p ->> 'dueDay')::int, due_day),
    responsible_person_id = coalesce((p ->> 'responsiblePersonId')::uuid, responsible_person_id),
    preferred_account_id = case when p ? 'preferredAccountId' then (p ->> 'preferredAccountId')::uuid else preferred_account_id end,
    end_month = case when p ? 'endMonth' then (case when p ->> 'endMonth' is null then null else ((p ->> 'endMonth') || '-01')::date end) else end_month end,
    paused = coalesce((p ->> 'paused')::boolean, paused),
    paused_from = case
      when (p ->> 'paused')::boolean is true and not v_rule.paused then v_from
      when (p ->> 'paused')::boolean is false then null
      else paused_from end,
    updated_at = now()
  where id = p_id
  returning * into v_rule;

  -- Pendentes a partir de applyFrom recebem os novos valores.
  update public.bill_occurrences o set
    description = v_rule.description,
    category_id = v_rule.category_id,
    expected_amount = v_rule.expected_amount,
    responsible_person_id = v_rule.responsible_person_id,
    due_date = app.bill_due_date(o.competence, v_rule.due_day)
  where o.rule_id = p_id and o.status = 'pending' and o.competence >= v_from;
  get diagnostics v_updated = row_count;

  -- Pausa / término cancelam pendências futuras (com motivo); retomar restaura.
  if v_rule.paused then
    update public.bill_occurrences set status = 'canceled', cancel_reason = 'paused'
    where rule_id = p_id and status = 'pending' and competence >= v_from;
  else
    update public.bill_occurrences set status = 'pending', cancel_reason = null
    where rule_id = p_id and status = 'canceled' and cancel_reason = 'paused' and competence >= v_from;
    -- meses do período pausado que nunca foram gerados ficam registrados como cancelados
    if v_old_paused and v_old_paused_from is not null and v_old_paused_from < v_from then
      insert into public.bill_occurrences (household_id, rule_id, competence, description, category_id, responsible_person_id, due_date, expected_amount, status, cancel_reason)
      select v_hh, p_id, m::date, v_rule.description, v_rule.category_id, v_rule.responsible_person_id,
             app.bill_due_date(m::date, v_rule.due_day), v_rule.expected_amount, 'canceled', 'paused'
      from generate_series(v_old_paused_from, (v_from - interval '1 month')::date, interval '1 month') m
      on conflict (rule_id, competence) do nothing;
    end if;
  end if;
  if v_rule.end_month is not null then
    update public.bill_occurrences set status = 'canceled', cancel_reason = 'ended'
    where rule_id = p_id and status = 'pending' and competence > v_rule.end_month;
  end if;

  perform app.audit(v_hh, v_person, 'update', 'bill_rule', p_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', p_id, 'updatedOccurrences', v_updated));
end $$;

-- Ajusta APENAS esta ocorrência (valor/vencimento) ou a cancela.
create or replace function public.update_bill_occurrence(p_id uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_occ public.bill_occurrences;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'update_bill_occurrence', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  select * into v_occ from public.bill_occurrences o where o.id = p_id and o.household_id = v_hh for update;
  if v_occ.id is null then perform app.raise_not_found('Ocorrência não encontrada.'); end if;
  if v_occ.status <> 'pending' then perform app.raise_conflict('Somente ocorrências pendentes podem ser alteradas.'); end if;

  if (p ->> 'cancel')::boolean is true then
    update public.bill_occurrences set status = 'canceled', cancel_reason = 'manual' where id = p_id;
  else
    update public.bill_occurrences set
      expected_amount = coalesce((p ->> 'expectedAmount')::numeric, expected_amount),
      due_date = coalesce((p ->> 'dueDate')::date, due_date)
    where id = p_id;
  end if;
  perform app.audit(v_hh, v_person, 'update', 'bill_occurrence', p_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', p_id));
end $$;

-- Pagamento: trava a ocorrência; dois pagamentos simultâneos geram no máximo uma despesa.
create or replace function public.pay_bill_occurrence(p_id uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_occ public.bill_occurrences;
  v_event uuid;
  v_balance numeric;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'pay_bill_occurrence', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  select * into v_occ from public.bill_occurrences o where o.id = p_id and o.household_id = v_hh for update;
  if v_occ.id is null then perform app.raise_not_found('Ocorrência não encontrada.'); end if;
  if v_occ.status = 'paid' then perform app.raise_conflict('Esta conta já foi paga nesta competência.'); end if;
  if v_occ.status = 'canceled' then perform app.raise_conflict('Esta ocorrência está cancelada.'); end if;

  -- Competência (mês da conta) e data do caixa são independentes:
  -- pagar a conta de novembro em dezembro baixa novembro e gera saída em dezembro.
  v_event := app.post_event(
    v_hh, 'expense', v_occ.description, (p ->> 'amount')::numeric, (p ->> 'date')::date,
    (p ->> 'accountId')::uuid, null, (p ->> 'createdByPersonId')::uuid,
    v_occ.category_id, 'shared', v_occ.competence, v_occ.responsible_person_id,
    jsonb_build_object('source', 'bill'), v_occ.id
  );
  update public.bill_occurrences set status = 'paid', paid_amount = (p ->> 'amount')::numeric, paid_date = (p ->> 'date')::date,
    payment_event_id = v_event where id = p_id;
  v_balance := app.account_balance((p ->> 'accountId')::uuid);
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', p_id, 'eventId', v_event, 'negativeBalance', v_balance < 0));
end $$;

create or replace function app.after_reverse_bills(p_household uuid, p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.bill_occurrences set status = 'pending', paid_amount = null, paid_date = null, payment_event_id = null
  where household_id = p_household and payment_event_id = p_event;
end $$;
revoke all on function app.after_reverse_bills(uuid, uuid) from public, anon;

revoke all on function public.ensure_bill_occurrences(date, date), public.create_bill_rule(jsonb, text, text),
  public.update_bill_rule(uuid, jsonb, text, text), public.update_bill_occurrence(uuid, jsonb, text, text),
  public.pay_bill_occurrence(uuid, jsonb, text, text) from public, anon;
grant execute on function public.ensure_bill_occurrences(date, date), public.create_bill_rule(jsonb, text, text),
  public.update_bill_rule(uuid, jsonb, text, text), public.update_bill_occurrence(uuid, jsonb, text, text),
  public.pay_bill_occurrence(uuid, jsonb, text, text) to authenticated;
