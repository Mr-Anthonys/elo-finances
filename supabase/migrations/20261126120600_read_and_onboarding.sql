-- =============================================================================
-- Leitura: views SECURITY INVOKER (RLS das tabelas base se aplica) que expõem
-- valores numeric como TEXTO — o PostgREST serializaria numeric como número
-- JSON e o cliente perderia precisão. Dashboard e totais mensais por RPC
-- (security invoker). Onboarding atômico e idempotente.
-- =============================================================================

create view public.v_transactions with (security_invoker = true) as
select e.id, e.household_id, e.kind, e.description, e.amount::text as amount, e.event_date,
  to_char(e.competence, 'YYYY-MM') as competence, e.category_id, c.name as category_name, c.icon as category_icon,
  e.scope, e.created_by_person_id, e.beneficiary_person_id, e.account_id, a.name as account_name,
  e.counter_account_id, a2.name as counter_account_name, e.status, e.reversal_reason, e.reversal_of,
  e.bill_occurrence_id, e.payroll_id, e.goal_id, e.details, e.created_at
from public.financial_events e
left join public.categories c on c.id = e.category_id
left join public.accounts a on a.id = e.account_id
left join public.accounts a2 on a2.id = e.counter_account_id;
grant select on public.v_transactions to authenticated;

create view public.v_accounts with (security_invoker = true) as
select a.id, a.household_id, a.name, a.kind, a.subtype, a.institution, a.indexer, a.liquidity, a.maturity_date, a.archived, a.created_at,
  coalesce(b.balance, 0)::text as balance,
  coalesce(b.balance_today, 0)::text as balance_today,
  coalesce(b.balance - b.valuation_total, 0)::text as net_contributed,
  coalesce(al.allocated, 0)::text as allocated,
  v.last_valuation_date,
  v.last_valuation_source
from public.accounts a
left join lateral (
  select sum(l.amount) as balance,
    sum(l.amount) filter (where l.entry_date <= (now() at time zone (select h.timezone from public.households h where h.id = a.household_id))::date) as balance_today,
    coalesce(sum(l.amount) filter (where e.kind = 'valuation' or (e.kind = 'reversal' and e.details ->> 'originalKind' = 'valuation')), 0) as valuation_total
  from public.ledger_entries l join public.financial_events e on e.id = l.event_id
  where l.account_id = a.id
) b on true
left join lateral (select sum(g.amount) as allocated from public.goal_allocations g where g.account_id = a.id) al on true
left join lateral (
  select e.event_date as last_valuation_date, coalesce(e.details ->> 'source', 'manual') as last_valuation_source
  from public.financial_events e where e.account_id = a.id and e.kind = 'valuation' and e.status = 'confirmed'
  order by e.event_date desc, e.created_at desc limit 1
) v on true;
grant select on public.v_accounts to authenticated;

create view public.v_bill_occurrences with (security_invoker = true) as
select o.id, o.household_id, o.rule_id, o.description, o.category_id, c.name as category_name, c.icon as category_icon,
  to_char(o.competence, 'YYYY-MM') as competence, o.due_date, o.expected_amount::text as expected_amount,
  o.paid_amount::text as paid_amount, o.paid_date, o.status, o.cancel_reason, o.responsible_person_id,
  r.preferred_account_id, o.payment_event_id,
  case
    when o.status = 'canceled' then 'cancelado'
    when o.status = 'paid' then 'pago'
    when o.due_date < t.today then 'vencido'
    when o.due_date = t.today then 'vence_hoje'
    when o.competence > date_trunc('month', t.today)::date then 'previsto'
    else 'a_vencer'
  end as display_status
from public.bill_occurrences o
join public.bill_rules r on r.id = o.rule_id
join public.households h on h.id = o.household_id
cross join lateral (select (now() at time zone h.timezone)::date as today) t
left join public.categories c on c.id = o.category_id;
grant select on public.v_bill_occurrences to authenticated;

create view public.v_bill_rules with (security_invoker = true) as
select r.id, r.household_id, r.description, r.category_id, r.expected_amount::text as expected_amount, r.due_day,
  r.responsible_person_id, r.preferred_account_id, to_char(r.start_month, 'YYYY-MM') as start_month,
  to_char(r.end_month, 'YYYY-MM') as end_month, r.paused, r.created_at
from public.bill_rules r;
grant select on public.v_bill_rules to authenticated;

create view public.v_goals with (security_invoker = true) as
with acc as (
  select a.id, coalesce((select sum(l.amount) from public.ledger_entries l where l.account_id = a.id), 0) as balance,
    coalesce((select sum(g.amount) from public.goal_allocations g where g.account_id = a.id), 0) as allocated
  from public.accounts a
), per as (
  select ga.goal_id, ga.account_id, sum(ga.amount) as amount from public.goal_allocations ga group by ga.goal_id, ga.account_id
)
select g.id, g.household_id, g.name, g.kind, g.target_amount::text as target_amount, g.target_date, g.priority, g.reason, g.status,
  g.debt_balance::text as debt_balance, g.debt_rate::text as debt_rate, g.debt_rate_unit, g.debt_term_months, g.created_at,
  coalesce(s.allocated, 0)::text as allocated,
  coalesce(s.covered, 0)::text as covered,
  coalesce(s.allocations, '[]'::jsonb) as allocations
from public.goals g
left join lateral (
  select sum(p.amount) as allocated,
    round(sum(p.amount * case when acc.allocated <= 0 then 1 else least(1, greatest(acc.balance, 0) / acc.allocated) end), 2) as covered,
    jsonb_agg(jsonb_build_object('accountId', p.account_id, 'accountName', a.name, 'amount', p.amount::text)) filter (where p.amount <> 0) as allocations
  from per p join acc on acc.id = p.account_id join public.accounts a on a.id = p.account_id
  where p.goal_id = g.id
) s on true;
grant select on public.v_goals to authenticated;

create view public.v_salary_contracts with (security_invoker = true) as
select c.id, c.household_id, c.person_id, c.kind, c.label, c.gross::text as gross, c.earnings, c.health_plan::text as health_plan,
  c.transport_voucher::text as transport_voucher, c.other_deductions, c.dependents, c.fgts_rate::text as fgts_rate,
  c.pay_rule, c.pay_day, c.mode, c.account_id, c.active, c.created_at
from public.salary_contracts c;
grant select on public.v_salary_contracts to authenticated;

create view public.v_payrolls with (security_invoker = true) as
select x.id, x.household_id, x.person_id, x.contract_id, to_char(x.competence, 'YYYY-MM') as competence, x.expected_pay_date,
  x.pay_date_reason, x.effective_pay_date, x.status, x.total_earnings::text as total_earnings, x.inss::text as inss,
  x.irrf::text as irrf, x.total_deductions::text as total_deductions, x.net::text as net, x.fgts::text as fgts,
  x.lines, x.warnings, x.params, x.adjustment_reason, x.receipt_event_id, x.received_amount::text as received_amount, x.created_at
from public.payrolls x;
grant select on public.v_payrolls to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard (security invoker: só enxerga dados do próprio casal via RLS)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_summary(p_month text, p_person uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_hh uuid := app.current_household_id();
  v_tz text;
  v_today date;
  v_start date;
  v_end date; -- exclusivo
  v_prev_start date;
  v_closing numeric;
  v_kind text;
  v_result jsonb;
begin
  if v_hh is null then raise exception using errcode = 'PT403', message = 'Conclua o cadastro do casal antes de continuar.'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception using errcode = 'PT422', message = 'Mês inválido.'; end if;
  select h.timezone into v_tz from public.households h where h.id = v_hh;
  v_today := (now() at time zone v_tz)::date;
  v_start := (p_month || '-01')::date;
  v_end := (v_start + interval '1 month')::date;
  v_prev_start := (v_start - interval '1 month')::date;

  if v_end <= v_today then
    v_kind := 'closed';
    select coalesce(sum(l.amount), 0) into v_closing from public.ledger_entries l join public.accounts a on a.id = l.account_id
    where a.kind = 'cash' and l.entry_date < v_end;
  elsif v_start <= v_today then
    v_kind := 'current';
    select coalesce(sum(l.amount), 0) into v_closing from public.ledger_entries l join public.accounts a on a.id = l.account_id
    where a.kind = 'cash' and l.entry_date <= v_today;
  else
    -- previsão: saldo de hoje + salários salvos ainda não recebidos − contas pendentes, até o fim do mês
    v_kind := 'future';
    select coalesce(sum(l.amount), 0) into v_closing from public.ledger_entries l join public.accounts a on a.id = l.account_id
    where a.kind = 'cash' and l.entry_date < v_end;
    v_closing := v_closing
      + coalesce((select sum(x.net) from public.payrolls x where x.status = 'saved' and x.expected_pay_date < v_end and x.expected_pay_date >= v_today), 0)
      - coalesce((select sum(o.expected_amount) from public.bill_occurrences o where o.status = 'pending' and o.due_date < v_end), 0);
  end if;

  with ev as (
    select e.* from public.financial_events e
    where e.status = 'confirmed' and e.event_date >= v_prev_start and e.event_date < v_end
      and (p_person is null or e.created_by_person_id = p_person)
  ), cur as (select * from ev where event_date >= v_start), prev as (select * from ev where event_date < v_start),
  days as (
    select d::date as day,
      coalesce((select sum(amount) from cur where kind = 'income' and event_date = d::date), 0) as income,
      coalesce((select sum(amount) from cur where kind = 'expense' and event_date = d::date), 0) as expense
    from generate_series(v_start, v_end - 1, interval '1 day') d
  ), cum as (
    select day, income, expense, sum(income) over (order by day) as income_cum, sum(expense) over (order by day) as expense_cum from days
  )
  select jsonb_build_object(
    'month', p_month,
    'today', v_today,
    'person', p_person,
    'availableNow', (select coalesce(sum(l.amount), 0) from public.ledger_entries l join public.accounts a on a.id = l.account_id
                     where a.kind = 'cash' and l.entry_date <= v_today)::text,
    'closingBalance', round(v_closing, 2)::text,
    'closingKind', v_kind,
    'income', (select coalesce(sum(amount), 0) from cur where kind = 'income')::text,
    'expense', (select coalesce(sum(amount), 0) from cur where kind = 'expense')::text,
    'incomeCount', (select count(*) from cur where kind = 'income'),
    'expenseCount', (select count(*) from cur where kind = 'expense'),
    'contributions', (select coalesce(sum(amount), 0) from cur where kind = 'contribution')::text,
    'previous', jsonb_build_object(
      'income', (select coalesce(sum(amount), 0) from prev where kind = 'income')::text,
      'expense', (select coalesce(sum(amount), 0) from prev where kind = 'expense')::text,
      'hasData', exists (select 1 from prev where kind in ('income', 'expense'))
    ),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('date', day, 'income', income::text, 'expense', expense::text,
                'incomeCum', income_cum::text, 'expenseCum', expense_cum::text) order by day), '[]'::jsonb) from cum),
    'hasAnyData', exists (select 1 from public.financial_events e where e.kind <> 'opening_balance')
  ) into v_result;
  return v_result;
end $$;
grant execute on function public.dashboard_summary(text, uuid) to authenticated;

-- Totais por mês (meses completos) para o motor de orientações.
create or replace function public.monthly_totals(p_from text, p_to text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
    'income', coalesce(t.income, 0)::text, 'expense', coalesce(t.expense, 0)::text, 'essentialExpense', coalesce(t.essential, 0)::text,
    'count', coalesce(t.n, 0)) order by m), '[]'::jsonb)
  from generate_series((p_from || '-01')::date, (p_to || '-01')::date, interval '1 month') m
  left join lateral (
    select sum(e.amount) filter (where e.kind = 'income') as income,
      sum(e.amount) filter (where e.kind = 'expense') as expense,
      sum(e.amount) filter (where e.kind = 'expense' and c.essential) as essential,
      count(*) as n
    from public.financial_events e left join public.categories c on c.id = e.category_id
    where e.status = 'confirmed' and e.event_date >= m::date and e.event_date < (m + interval '1 month')::date
  ) t on true
$$;
grant execute on function public.monthly_totals(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Onboarding: atômico e idempotente. Um usuário = no máximo um casal.
-- ---------------------------------------------------------------------------
create or replace function public.complete_onboarding(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hh uuid;
  v_p1 uuid;
  v_p2 uuid;
  v_acc uuid;
  v_opening numeric := coalesce((p ->> 'openingBalance')::numeric, 0);
begin
  if v_uid is null then raise exception using errcode = 'PT401', message = 'Sessão inválida.'; end if;
  select h.id into v_hh from public.households h where h.owner_user_id = v_uid;
  if v_hh is not null then return jsonb_build_object('id', v_hh, 'alreadyExisted', true); end if;

  if lower(btrim(p ->> 'person1')) = lower(btrim(p ->> 'person2')) then
    perform app.raise_invalid('Escolha dois nomes diferentes para identificar os lançamentos.');
  end if;
  if v_opening < 0 then perform app.raise_invalid('O saldo inicial não pode ser negativo.'); end if;

  begin
    insert into public.households (owner_user_id, name, city, state, start_date)
    values (v_uid, nullif(btrim(p ->> 'coupleName'), ''), btrim(p ->> 'city'), upper(p ->> 'state'), (p ->> 'startDate')::date)
    returning id into v_hh;
  exception when unique_violation then
    select h.id into v_hh from public.households h where h.owner_user_id = v_uid;
    return jsonb_build_object('id', v_hh, 'alreadyExisted', true);
  end;

  insert into public.household_people (household_id, position, name) values (v_hh, 1, btrim(p ->> 'person1')) returning id into v_p1;
  insert into public.household_people (household_id, position, name) values (v_hh, 2, btrim(p ->> 'person2')) returning id into v_p2;

  insert into public.categories (household_id, name, kind, icon, essential) values
    (v_hh, 'Moradia', 'expense', 'home', true),
    (v_hh, 'Alimentação', 'expense', 'food', true),
    (v_hh, 'Transporte', 'expense', 'car', true),
    (v_hh, 'Saúde', 'expense', 'heart', true),
    (v_hh, 'Serviços', 'expense', 'phone', true),
    (v_hh, 'Educação', 'expense', 'book', true),
    (v_hh, 'Lazer', 'expense', 'screen', false),
    (v_hh, 'Compras', 'expense', 'shopping', false),
    (v_hh, 'Outros', 'expense', 'coin', false),
    (v_hh, 'Salário', 'income', 'briefcase', false),
    (v_hh, 'Renda extra', 'income', 'salary', false),
    (v_hh, 'Outras receitas', 'income', 'coin', false);

  insert into public.accounts (household_id, name, kind, subtype, created_by_person_id)
  values (v_hh, coalesce(nullif(btrim(p ->> 'accountName'), ''), 'Conta do casal'), 'cash', 'checking', v_p1)
  returning id into v_acc;

  -- Saldo inicial datado e rastreável (registrado mesmo quando zero).
  perform app.post_event(v_hh, 'opening_balance', 'Saldo inicial', v_opening, (p ->> 'startDate')::date,
    v_acc, null, v_p1, null, 'shared', null, null, jsonb_build_object('source', 'onboarding'));

  perform app.audit(v_hh, null, 'create', 'household', v_hh, jsonb_build_object('city', p ->> 'city', 'state', p ->> 'state'));
  return jsonb_build_object('id', v_hh, 'alreadyExisted', false);
end $$;
revoke all on function public.complete_onboarding(jsonb) from public, anon;
grant execute on function public.complete_onboarding(jsonb) to authenticated;
