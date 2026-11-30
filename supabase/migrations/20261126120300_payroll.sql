-- =============================================================================
-- Salários: contrato (configuração versionada) → folha por competência
-- (snapshot imutável de proventos, descontos, parâmetros e líquido) →
-- recebimento confirmado (UMA receita no mês da data efetiva).
-- FGTS é informativo: não é desconto, não reduz o líquido, não entra no caixa.
-- =============================================================================

create table public.salary_contracts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  person_id uuid not null,
  kind text not null check (kind in ('clt', 'other')),
  label text check (label is null or char_length(label) <= 60),
  gross numeric(14, 2) not null check (gross >= 0),
  earnings jsonb not null default '[]'::jsonb check (jsonb_typeof(earnings) = 'array'),
  health_plan numeric(14, 2) not null default 0 check (health_plan >= 0),
  transport_voucher numeric(14, 2) not null default 0 check (transport_voucher >= 0),
  other_deductions jsonb not null default '[]'::jsonb check (jsonb_typeof(other_deductions) = 'array'),
  dependents smallint not null default 0 check (dependents between 0 and 20),
  fgts_rate numeric(5, 4) not null default 0.08 check (fgts_rate in (0, 0.02, 0.08)),
  pay_rule text not null default 'fifth_business_day' check (pay_rule in ('fifth_business_day', 'fixed_day')),
  pay_day smallint check (pay_day is null or pay_day between 1 and 31),
  mode text not null default 'auto' check (mode in ('auto', 'manual')),
  account_id uuid,
  active boolean not null default true,
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  replaced_at timestamptz,
  unique (household_id, id),
  check (pay_rule <> 'fixed_day' or pay_day is not null),
  check (kind = 'clt' or fgts_rate = 0),
  foreign key (household_id, person_id) references public.household_people (household_id, id),
  foreign key (household_id, account_id) references public.accounts (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id)
);
create unique index salary_contracts_one_active on public.salary_contracts (household_id, person_id) where active;

create table public.payrolls (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  person_id uuid not null,
  contract_id uuid,
  competence date not null check (extract(day from competence) = 1),
  expected_pay_date date not null,
  pay_date_reason text check (pay_date_reason is null or char_length(pay_date_reason) <= 140),
  status text not null default 'saved' check (status in ('saved', 'received', 'canceled')),
  total_earnings numeric(14, 2) not null check (total_earnings >= 0),
  inss numeric(14, 2) not null check (inss >= 0),
  irrf numeric(14, 2) not null check (irrf >= 0),
  total_deductions numeric(14, 2) not null check (total_deductions >= 0),
  net numeric(14, 2) not null,
  fgts numeric(14, 2) not null default 0 check (fgts >= 0),
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  warnings jsonb not null default '[]'::jsonb,
  params jsonb not null default '{}'::jsonb,
  adjustment_reason text check (adjustment_reason is null or char_length(adjustment_reason) <= 140),
  receipt_event_id uuid,
  received_amount numeric(14, 2),
  effective_pay_date date,
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (net = total_earnings - total_deductions),
  check ((status = 'received') = (receipt_event_id is not null)),
  foreign key (household_id, person_id) references public.household_people (household_id, id),
  foreign key (household_id, contract_id) references public.salary_contracts (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id),
  foreign key (household_id, receipt_event_id) references public.financial_events (household_id, id)
);
create unique index payrolls_one_per_competence on public.payrolls (household_id, person_id, competence) where status <> 'canceled';

alter table public.financial_events
  add constraint financial_events_payroll_fk foreign key (household_id, payroll_id) references public.payrolls (household_id, id);

alter table public.salary_contracts enable row level security;
alter table public.payrolls enable row level security;
create policy salary_contracts_select on public.salary_contracts for select to authenticated using (household_id = (select app.current_household_id()));
create policy payrolls_select on public.payrolls for select to authenticated using (household_id = (select app.current_household_id()));
revoke all on public.salary_contracts, public.payrolls from anon;
revoke insert, update, delete on public.salary_contracts, public.payrolls from authenticated;
grant select on public.salary_contracts, public.payrolls to authenticated;

-- Novo contrato substitui o ativo (histórico preservado; folhas antigas não mudam).
create or replace function public.save_salary_contract(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_id uuid;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_owner uuid := (p ->> 'personId')::uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'save_salary_contract', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  perform app.assert_person(v_hh, v_owner);

  update public.salary_contracts set active = false, replaced_at = now()
  where household_id = v_hh and person_id = v_owner and active;

  insert into public.salary_contracts (household_id, person_id, kind, label, gross, earnings, health_plan, transport_voucher,
    other_deductions, dependents, fgts_rate, pay_rule, pay_day, mode, account_id, created_by_person_id)
  values (v_hh, v_owner, p ->> 'kind', p ->> 'label', (p ->> 'gross')::numeric, coalesce(p -> 'earnings', '[]'::jsonb),
    coalesce((p ->> 'healthPlan')::numeric, 0), coalesce((p ->> 'transportVoucher')::numeric, 0),
    coalesce(p -> 'otherDeductions', '[]'::jsonb), coalesce((p ->> 'dependents')::int, 0),
    case when p ->> 'kind' = 'clt' then coalesce((p ->> 'fgtsRate')::numeric, 0.08) else 0 end,
    coalesce(p ->> 'payRule', 'fifth_business_day'), (p ->> 'payDay')::int, coalesce(p ->> 'mode', 'auto'),
    (p ->> 'accountId')::uuid, v_person)
  returning id into v_id;

  perform app.audit(v_hh, v_person, 'create', 'salary_contract', v_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id));
end $$;

-- Salva (ou substitui enquanto não recebida) a folha de uma competência.
-- Os valores vêm do cálculo do servidor (tabelas versionadas) ou do holerite.
create or replace function public.save_payroll(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_owner uuid := (p ->> 'personId')::uuid;
  v_comp date := ((p ->> 'competence') || '-01')::date;
  v_existing public.payrolls;
  v_id uuid;
  v_contract uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'save_payroll', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  perform app.assert_person(v_hh, v_owner);
  if (p ->> 'net')::numeric is null then perform app.raise_invalid('Informe os valores do holerite antes de salvar.'); end if;

  select c.id into v_contract from public.salary_contracts c where c.household_id = v_hh and c.person_id = v_owner and c.active;

  select * into v_existing from public.payrolls x
  where x.household_id = v_hh and x.person_id = v_owner and x.competence = v_comp and x.status <> 'canceled' for update;

  if v_existing.id is not null and v_existing.status = 'received' then
    perform app.raise_conflict('A folha desta competência já foi recebida. Estorne o recebimento para alterá-la.');
  end if;

  if v_existing.id is not null then
    update public.payrolls set
      contract_id = v_contract,
      expected_pay_date = (p ->> 'expectedPayDate')::date,
      pay_date_reason = p ->> 'payDateReason',
      total_earnings = (p ->> 'totalEarnings')::numeric,
      inss = (p ->> 'inss')::numeric,
      irrf = (p ->> 'irrf')::numeric,
      total_deductions = (p ->> 'totalDeductions')::numeric,
      net = (p ->> 'net')::numeric,
      fgts = coalesce((p ->> 'fgts')::numeric, 0),
      lines = p -> 'lines',
      warnings = coalesce(p -> 'warnings', '[]'::jsonb),
      params = coalesce(p -> 'params', '{}'::jsonb),
      adjustment_reason = p ->> 'adjustmentReason',
      created_by_person_id = v_person,
      updated_at = now()
    where id = v_existing.id
    returning id into v_id;
    perform app.audit(v_hh, v_person, 'update', 'payroll', v_id, jsonb_build_object('before', to_jsonb(v_existing)));
  else
    insert into public.payrolls (household_id, person_id, contract_id, competence, expected_pay_date, pay_date_reason,
      total_earnings, inss, irrf, total_deductions, net, fgts, lines, warnings, params, adjustment_reason, created_by_person_id)
    values (v_hh, v_owner, v_contract, v_comp, (p ->> 'expectedPayDate')::date, p ->> 'payDateReason',
      (p ->> 'totalEarnings')::numeric, (p ->> 'inss')::numeric, (p ->> 'irrf')::numeric, (p ->> 'totalDeductions')::numeric,
      (p ->> 'net')::numeric, coalesce((p ->> 'fgts')::numeric, 0), p -> 'lines', coalesce(p -> 'warnings', '[]'::jsonb),
      coalesce(p -> 'params', '{}'::jsonb), p ->> 'adjustmentReason', v_person)
    returning id into v_id;
    perform app.audit(v_hh, v_person, 'create', 'payroll', v_id, '{}'::jsonb);
  end if;
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id));
end $$;

-- Recebimento: UMA receita vinculada à folha, no mês da data EFETIVA.
create or replace function public.receive_payroll(p_id uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_pay public.payrolls;
  v_event uuid;
  v_name text;
  v_cat uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'receive_payroll', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  select * into v_pay from public.payrolls x where x.id = p_id and x.household_id = v_hh for update;
  if v_pay.id is null then perform app.raise_not_found('Folha não encontrada.'); end if;
  if v_pay.status = 'received' then perform app.raise_conflict('Este salário já foi recebido.'); end if;
  if v_pay.status = 'canceled' then perform app.raise_conflict('Esta folha foi cancelada.'); end if;

  select hp.name into v_name from public.household_people hp where hp.id = v_pay.person_id;
  select c.id into v_cat from public.categories c where c.household_id = v_hh and c.kind = 'income' and c.name = 'Salário';

  v_event := app.post_event(
    v_hh, 'income', 'Salário de ' || v_name || ' · ' || to_char(v_pay.competence, 'MM/YYYY'),
    (p ->> 'amount')::numeric, (p ->> 'date')::date, (p ->> 'accountId')::uuid, null, (p ->> 'createdByPersonId')::uuid,
    v_cat, 'shared', v_pay.competence, v_pay.person_id, jsonb_build_object('source', 'payroll'),
    null, v_pay.id
  );
  update public.payrolls set status = 'received', receipt_event_id = v_event, received_amount = (p ->> 'amount')::numeric,
    effective_pay_date = (p ->> 'date')::date, updated_at = now()
  where id = p_id;
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', p_id, 'eventId', v_event));
end $$;

create or replace function public.cancel_payroll(p_id uuid, p_person uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_hh uuid := app.require_household(); v_status text;
begin
  perform app.assert_person(v_hh, p_person);
  select x.status into v_status from public.payrolls x where x.id = p_id and x.household_id = v_hh for update;
  if v_status is null then perform app.raise_not_found('Folha não encontrada.'); end if;
  if v_status <> 'saved' then perform app.raise_conflict('Somente folhas ainda não recebidas podem ser canceladas.'); end if;
  update public.payrolls set status = 'canceled', updated_at = now() where id = p_id;
  perform app.audit(v_hh, p_person, 'cancel', 'payroll', p_id, '{}'::jsonb);
  return jsonb_build_object('id', p_id);
end $$;

create or replace function app.after_reverse_payroll(p_household uuid, p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.payrolls set status = 'saved', receipt_event_id = null, received_amount = null, effective_pay_date = null, updated_at = now()
  where household_id = p_household and receipt_event_id = p_event;
end $$;
revoke all on function app.after_reverse_payroll(uuid, uuid) from public, anon;

revoke all on function public.save_salary_contract(jsonb, text, text), public.save_payroll(jsonb, text, text),
  public.receive_payroll(uuid, jsonb, text, text), public.cancel_payroll(uuid, uuid) from public, anon;
grant execute on function public.save_salary_contract(jsonb, text, text), public.save_payroll(jsonb, text, text),
  public.receive_payroll(uuid, jsonb, text, text), public.cancel_payroll(uuid, uuid) to authenticated;
