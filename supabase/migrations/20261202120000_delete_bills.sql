-- =============================================================================
-- Excluir contas fixas a pagar, preservando o histórico financeiro.
--  * "this"   → só a ocorrência escolhida some (cancel_reason = 'deleted').
--  * "future" → a recorrência para a partir da competência escolhida; pendências
--               desse mês em diante somem. Se for desde o 1º mês, a regra inteira
--               é excluída (deleted_at) e não gera mais ocorrências.
--  * Ocorrências PAGAS nunca são apagadas: o pagamento é uma despesa no livro-razão
--    (para removê-lo, estorne o lançamento).
-- =============================================================================

alter table public.bill_rules add column deleted_at timestamptz;

-- Geração sob demanda ignora regras excluídas.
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
    and r.deleted_at is null
    and m::date >= r.start_month
    and (r.end_month is null or m::date <= r.end_month)
    and not (r.paused and m::date >= coalesce(r.paused_from, r.start_month))
  on conflict (rule_id, competence) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.delete_bill(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_scope text := p ->> 'scope';
  v_occ public.bill_occurrences;
  v_rule public.bill_rules;
  v_count int;
  v_rule_deleted boolean := false;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'delete_bill', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_scope not in ('this', 'future') then perform app.raise_invalid('Escolha o que excluir.'); end if;

  select * into v_occ from public.bill_occurrences o where o.id = (p ->> 'occurrenceId')::uuid and o.household_id = v_hh for update;
  if v_occ.id is null then perform app.raise_not_found('Conta não encontrada.'); end if;
  select * into v_rule from public.bill_rules r where r.id = v_occ.rule_id and r.household_id = v_hh for update;
  if v_rule.deleted_at is not null then perform app.raise_conflict('Esta conta fixa já foi excluída.'); end if;

  if v_scope = 'this' then
    if v_occ.status = 'paid' then
      perform app.raise_conflict('Esta conta já foi paga. Para removê-la, estorne o pagamento em Lançamentos.');
    end if;
    if v_occ.status = 'canceled' and v_occ.cancel_reason = 'deleted' then
      perform app.raise_conflict('Esta conta já foi excluída deste mês.');
    end if;
    update public.bill_occurrences set status = 'canceled', cancel_reason = 'deleted' where id = v_occ.id;
    v_count := 1;
  else
    update public.bill_occurrences set status = 'canceled', cancel_reason = 'deleted'
    where rule_id = v_rule.id and competence >= v_occ.competence and status <> 'paid';
    get diagnostics v_count = row_count;
    if v_occ.competence <= v_rule.start_month then
      update public.bill_rules set deleted_at = now(), updated_at = now() where id = v_rule.id;
      v_rule_deleted := true;
    else
      update public.bill_rules set end_month = least(coalesce(end_month, 'infinity'::date), (v_occ.competence - interval '1 month')::date), updated_at = now()
      where id = v_rule.id;
    end if;
  end if;

  perform app.audit(v_hh, v_person, 'delete', 'bill_rule', v_rule.id,
    jsonb_build_object('scope', v_scope, 'from', to_char(v_occ.competence, 'YYYY-MM'), 'canceled', v_count, 'ruleDeleted', v_rule_deleted));
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('ruleId', v_rule.id, 'canceled', v_count, 'ruleDeleted', v_rule_deleted));
end $$;
revoke all on function public.delete_bill(jsonb, text, text) from public, anon;
grant execute on function public.delete_bill(jsonb, text, text) to authenticated;

-- Regras excluídas não aparecem mais.
create or replace view public.v_bill_rules with (security_invoker = true) as
select r.id, r.household_id, r.description, r.category_id, r.expected_amount::text as expected_amount, r.due_day,
  r.responsible_person_id, r.preferred_account_id, to_char(r.start_month, 'YYYY-MM') as start_month,
  to_char(r.end_month, 'YYYY-MM') as end_month, r.paused, r.created_at
from public.bill_rules r
where r.deleted_at is null;
