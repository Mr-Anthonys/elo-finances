-- =============================================================================
-- Antecipar parcelas de uma compra no cartão (como no Nubank):
--  * o casal escolhe QUANTAS parcelas antecipar;
--  * são antecipadas as ÚLTIMAS parcelas ainda em faturas futuras;
--  * elas são estornadas e viram UM lançamento na FATURA ATUAL (aberta);
--  * valor cobrado = soma das parcelas, ou menor se houve desconto do banco;
--  * as demais parcelas seguem nas faturas de sempre.
-- Estornar a compra depois desfaz também a antecipação.
-- =============================================================================

create or replace function public.anticipate_card_installments(p_purchase uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_pur public.card_purchases;
  v_card public.accounts;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_count int := (p ->> 'count')::int;
  v_today date;
  v_current date;
  v_due date;
  v_ids uuid[];
  v_numbers int[];
  v_sum numeric;
  v_amount numeric;
  v_id uuid;
  v_ev uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'anticipate_card_installments', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_count is null or v_count < 1 then perform app.raise_invalid('Escolha quantas parcelas antecipar.'); end if;

  select * into v_pur from public.card_purchases c where c.id = p_purchase and c.household_id = v_hh for update;
  if v_pur.id is null then perform app.raise_not_found('Compra não encontrada.'); end if;
  if v_pur.status <> 'confirmed' then perform app.raise_conflict('Esta compra foi estornada.'); end if;
  select * into v_card from public.accounts a where a.id = v_pur.card_account_id and a.household_id = v_hh for update;

  -- Fatura atual = a que recebe uma compra feita hoje (fechamento depois de hoje).
  v_today := app.household_today(v_hh);
  v_current := app.card_first_invoice(v_today, v_card.closing_day, v_card.due_day);
  v_due := (app.card_invoice_dates(v_current, v_card.closing_day, v_card.due_day)).due;

  -- As ÚLTIMAS parcelas ainda em faturas futuras.
  select array_agg(id order by installment_number), array_agg(installment_number order by installment_number), sum(amount)
    into v_ids, v_numbers, v_sum
  from (
    select e.id, e.installment_number, e.amount from public.financial_events e
    where e.card_purchase_id = v_pur.id and e.household_id = v_hh and e.kind = 'expense' and e.status = 'confirmed'
      and e.installment_number is not null and e.invoice_month > v_current
    order by e.installment_number desc
    limit v_count
  ) x;
  if v_ids is null or array_length(v_ids, 1) < v_count then
    perform app.raise_invalid('Só ' || coalesce(array_length(v_ids, 1), 0) || ' parcela(s) podem ser antecipadas (as que estão em faturas futuras).');
  end if;

  v_amount := coalesce((p ->> 'amount')::numeric, v_sum);
  if v_amount <= 0 or v_amount <> round(v_amount, 2) then perform app.raise_invalid('Informe o valor cobrado na antecipação.'); end if;
  if v_amount > v_sum then perform app.raise_invalid('O valor cobrado não pode passar da soma das parcelas (' || to_char(v_sum, 'FM999G999G990D00') || ').'); end if;

  perform set_config('app.card_reversal', 'on', true);
  foreach v_id in array v_ids loop
    perform app.reverse_event_internal(v_hh, v_id, v_person, 'Antecipada para a fatura de ' || to_char(v_current, 'MM/YYYY'));
  end loop;
  perform set_config('app.card_reversal', 'off', true);

  insert into public.financial_events (household_id, kind, description, amount, event_date, competence, category_id, scope,
    account_id, created_by_person_id, details, card_purchase_id, installment_number, installment_count, invoice_month)
  values (v_hh, 'expense',
    left(v_pur.description || ' · antecipação ' || case when v_count = 1 then 'da parcela ' || v_numbers[1] else 'das parcelas ' || v_numbers[1] || ' a ' || v_numbers[array_length(v_numbers, 1)] end, 120),
    v_amount, v_due, v_current, v_pur.category_id, v_pur.scope, v_card.id, v_person,
    jsonb_build_object('source', 'card', 'anticipation', true, 'installments', to_jsonb(v_numbers), 'originalTotal', v_sum::text, 'discount', (v_sum - v_amount)::text),
    v_pur.id, null, v_pur.installments, v_current)
  returning id into v_ev;
  insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values (v_hh, v_ev, v_card.id, -v_amount, v_due);

  perform app.audit(v_hh, v_person, 'anticipate', 'card_purchase', v_pur.id,
    jsonb_build_object('installments', to_jsonb(v_numbers), 'invoice', to_char(v_current, 'YYYY-MM'), 'total', v_sum::text, 'charged', v_amount::text));
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object(
    'id', v_ev, 'invoiceMonth', to_char(v_current, 'YYYY-MM'), 'due', v_due,
    'installments', to_jsonb(v_numbers), 'originalTotal', v_sum::text, 'charged', v_amount::text, 'discount', (v_sum - v_amount)::text));
end $$;
revoke all on function public.anticipate_card_installments(uuid, jsonb, text, text) from public, anon;
grant execute on function public.anticipate_card_installments(uuid, jsonb, text, text) to authenticated;
