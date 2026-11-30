-- =============================================================================
-- Cartões de crédito.
--  * Cartão = conta de PASSIVO (accounts.kind = 'credit_card'); saldo negativo = dívida.
--  * Compra parcelada = card_purchases + UMA despesa por parcela, lançada no
--    cartão na data de VENCIMENTO da fatura daquela parcela (invoice_month).
--    → cada parcela conta no orçamento do mês da sua fatura; o disponível não muda.
--  * Pagamento de fatura = evento 'card_payment': sai do disponível e abate a
--    dívida do cartão. NÃO é despesa (as parcelas já foram contadas).
--  * A regra de datas é a mesma de packages/shared/src/cards (teste de integração compara).
-- =============================================================================

-- ---------- accounts: novo tipo e campos do cartão ----------
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.accounts'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%subtype%' or pg_get_constraintdef(oid) ilike 'CHECK ((kind = ANY%')
  loop
    execute format('alter table public.accounts drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.accounts
  add column closing_day smallint check (closing_day between 1 and 31),
  add column due_day smallint check (due_day between 1 and 31),
  add column credit_limit numeric(14, 2) check (credit_limit is null or credit_limit >= 0),
  add column brand text check (brand is null or char_length(brand) <= 30),
  add constraint accounts_kind_check check (kind in ('cash', 'investment', 'credit_card')),
  add constraint accounts_subtype_check check (
    (kind = 'cash' and subtype in ('checking', 'savings', 'wallet', 'other_cash')) or
    (kind = 'investment' and subtype in ('tesouro_selic', 'cdb', 'tesouro_ipca', 'lci_lca', 'tesouro_prefixado', 'fundo', 'acoes', 'other_investment')) or
    (kind = 'credit_card' and subtype = 'credit_card')
  ),
  add constraint accounts_card_days check ((kind = 'credit_card') = (closing_day is not null and due_day is not null));

-- Dias de fechamento/vencimento definem as faturas já lançadas: não são editáveis.
grant update (credit_limit, brand) on public.accounts to authenticated;

-- ---------- financial_events: pagamento de fatura e vínculo com parcelas ----------
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.financial_events'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike 'CHECK ((kind = ANY%'
  loop
    execute format('alter table public.financial_events drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.financial_events
  add constraint financial_events_kind_check check (kind in ('opening_balance', 'income', 'expense', 'transfer', 'contribution', 'redemption', 'valuation', 'reversal', 'card_payment')),
  add column card_purchase_id uuid,
  add column installment_number smallint,
  add column installment_count smallint,
  add column invoice_month date check (invoice_month is null or extract(day from invoice_month) = 1);

-- Pagamento de fatura também tem contrapartida (o cartão).
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.financial_events'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%counter_account_id IS NOT NULL%'
  loop
    execute format('alter table public.financial_events drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.financial_events add constraint financial_events_counter_check
  check (kind = 'reversal' or (kind in ('transfer', 'contribution', 'redemption', 'card_payment')) = (counter_account_id is not null));

-- ---------- compras ----------
create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  card_account_id uuid not null,
  description text not null check (char_length(description) between 1 and 80),
  total_amount numeric(14, 2) not null check (total_amount > 0 and total_amount <= 999999999.99),
  installments smallint not null check (installments between 1 and 48),
  purchase_date date not null,
  first_invoice_month date not null check (extract(day from first_invoice_month) = 1),
  category_id uuid,
  scope text not null default 'shared' check (scope in ('shared', 'personal')),
  created_by_person_id uuid not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'reversed')),
  reversal_reason text,
  reversed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, card_account_id) references public.accounts (household_id, id),
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, created_by_person_id) references public.household_people (household_id, id)
);
create index card_purchases_card_idx on public.card_purchases (card_account_id, purchase_date desc);

alter table public.financial_events
  add constraint financial_events_card_purchase_fk foreign key (household_id, card_purchase_id) references public.card_purchases (household_id, id);
create index financial_events_invoice_idx on public.financial_events (account_id, invoice_month) where invoice_month is not null;
create index financial_events_invoice_counter_idx on public.financial_events (counter_account_id, invoice_month) where invoice_month is not null;

alter table public.card_purchases enable row level security;
create policy card_purchases_select on public.card_purchases for select to authenticated using (household_id = (select app.current_household_id()));
revoke all on public.card_purchases from anon;
revoke insert, update, delete on public.card_purchases from authenticated;
grant select on public.card_purchases to authenticated;

-- ---------- regra de datas (espelho de packages/shared/src/cards) ----------
create or replace function app.card_invoice_dates(p_month date, p_closing int, p_due int, out closing date, out due date)
language sql immutable set search_path = '' as $$
  select app.bill_due_date(case when p_due > p_closing then p_month else (p_month - interval '1 month')::date end, p_closing),
         app.bill_due_date(p_month, p_due)
$$;

create or replace function app.card_first_invoice(p_purchase date, p_closing int, p_due int) returns date
language plpgsql immutable set search_path = '' as $$
declare v_m date := (date_trunc('month', p_purchase) - interval '1 month')::date; i int;
begin
  for i in 1..4 loop
    if p_purchase < (app.card_invoice_dates(v_m, p_closing, p_due)).closing then return v_m; end if;
    v_m := (v_m + interval '1 month')::date;
  end loop;
  return v_m;
end $$;
grant execute on function app.card_invoice_dates(date, int, int), app.card_first_invoice(date, int, int) to authenticated;

-- Exposto para o teste de concordância TS × SQL.
create or replace function public.card_first_invoice_preview(p_purchase date, p_closing int, p_due int) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'closing', (app.card_invoice_dates(m, p_closing, p_due)).closing, 'due', (app.card_invoice_dates(m, p_closing, p_due)).due)
  from (select app.card_first_invoice(p_purchase, p_closing, p_due) as m) x
$$;
grant execute on function public.card_first_invoice_preview(date, int, int) to authenticated;

-- ---------- criar cartão ----------
create or replace function public.create_credit_card(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_id uuid;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'create_credit_card', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  insert into public.accounts (household_id, name, kind, subtype, institution, brand, closing_day, due_day, credit_limit, created_by_person_id)
  values (v_hh, btrim(p ->> 'name'), 'credit_card', 'credit_card', p ->> 'institution', p ->> 'brand',
          (p ->> 'closingDay')::int, (p ->> 'dueDay')::int, (p ->> 'creditLimit')::numeric, v_person)
  returning id into v_id;
  perform app.audit(v_hh, v_person, 'create', 'credit_card', v_id, p - 'createdByPersonId');
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_id));
end $$;

-- ---------- compra (à vista ou parcelada) ----------
create or replace function public.create_card_purchase(p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_card public.accounts;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_total numeric := (p ->> 'totalAmount')::numeric;
  v_n int := (p ->> 'installments')::int;
  v_date date := (p ->> 'purchaseDate')::date;
  v_cat uuid := (p ->> 'categoryId')::uuid;
  v_first date;
  v_purchase uuid;
  v_cents bigint;
  v_base bigint;
  v_amount numeric;
  v_inv date;
  v_due date;
  v_ev uuid;
  v_k int;
  v_cat_kind text;
  v_debt numeric;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'create_card_purchase', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_total is null or v_total <= 0 or v_total <> round(v_total, 2) then perform app.raise_invalid('Informe um valor maior que zero, com até 2 casas.'); end if;
  if v_n is null or v_n < 1 or v_n > 48 then perform app.raise_invalid('Parcelas entre 1 e 48.'); end if;
  if v_date is null then perform app.raise_invalid('Informe a data da compra.'); end if;

  select * into v_card from public.accounts a where a.id = (p ->> 'cardAccountId')::uuid and a.household_id = v_hh for update;
  if v_card.id is null or v_card.kind <> 'credit_card' then perform app.raise_not_found('Cartão não encontrado.'); end if;
  if v_card.archived then perform app.raise_invalid('Este cartão está arquivado.'); end if;
  if v_cat is not null then
    select c.kind into v_cat_kind from public.categories c where c.id = v_cat and c.household_id = v_hh;
    if v_cat_kind is distinct from 'expense' then perform app.raise_invalid('Escolha uma categoria de despesa deste casal.'); end if;
  end if;

  v_first := app.card_first_invoice(v_date, v_card.closing_day, v_card.due_day);
  insert into public.card_purchases (household_id, card_account_id, description, total_amount, installments, purchase_date, first_invoice_month, category_id, scope, created_by_person_id)
  values (v_hh, v_card.id, btrim(p ->> 'description'), v_total, v_n, v_date, v_first, v_cat, coalesce(p ->> 'scope', 'shared'), v_person)
  returning id into v_purchase;

  -- Centavos inteiros; a sobra do arredondamento vai na 1ª parcela.
  v_cents := (v_total * 100)::bigint;
  v_base := v_cents / v_n;
  for v_k in 1..v_n loop
    v_amount := (case when v_k = 1 then v_cents - v_base * (v_n - 1) else v_base end)::numeric / 100;
    v_inv := (v_first + make_interval(months => v_k - 1))::date;
    v_due := (app.card_invoice_dates(v_inv, v_card.closing_day, v_card.due_day)).due;
    insert into public.financial_events (household_id, kind, description, amount, event_date, competence, category_id, scope,
      account_id, created_by_person_id, details, card_purchase_id, installment_number, installment_count, invoice_month)
    values (v_hh, 'expense', btrim(p ->> 'description'), v_amount, v_due, v_inv, v_cat, coalesce(p ->> 'scope', 'shared'),
      v_card.id, v_person, jsonb_build_object('source', 'card', 'purchaseDate', v_date), v_purchase, v_k, v_n, v_inv)
    returning id into v_ev;
    insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values (v_hh, v_ev, v_card.id, -v_amount, v_due);
  end loop;

  perform app.audit(v_hh, v_person, 'create', 'card_purchase', v_purchase, jsonb_build_object('total', v_total::text, 'installments', v_n));
  v_debt := -app.account_balance(v_card.id);
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object(
    'id', v_purchase,
    'firstInvoice', jsonb_build_object('month', to_char(v_first, 'YYYY-MM'),
      'closing', (app.card_invoice_dates(v_first, v_card.closing_day, v_card.due_day)).closing,
      'due', (app.card_invoice_dates(v_first, v_card.closing_day, v_card.due_day)).due),
    'overLimit', v_card.credit_limit is not null and v_debt > v_card.credit_limit
  ));
end $$;

-- ---------- estorno da compra inteira ----------
-- Parcelas só podem ser estornadas junto com a compra (o estorno genérico é bloqueado).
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
  if v_ev.card_purchase_id is not null and coalesce(current_setting('app.card_reversal', true), '') <> 'on' then
    perform app.raise_conflict('Esta é uma parcela de compra no cartão. Estorne a compra inteira na tela do cartão.');
  end if;

  perform app.lock_account(p_household, v_ev.account_id);
  if v_ev.counter_account_id is not null then perform app.lock_account(p_household, v_ev.counter_account_id); end if;

  insert into public.financial_events (
    household_id, kind, description, amount, event_date, competence, category_id, scope,
    account_id, counter_account_id, created_by_person_id, reversal_of, reversal_reason, details, invoice_month
  ) values (
    p_household, 'reversal', left('Estorno · ' || v_ev.description, 120), v_ev.amount, v_ev.event_date, v_ev.competence, v_ev.category_id, v_ev.scope,
    v_ev.account_id, v_ev.counter_account_id, p_person, v_ev.id, p_reason, jsonb_build_object('originalKind', v_ev.kind), v_ev.invoice_month
  ) returning id into v_rev;

  insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date)
  select p_household, v_rev, l.account_id, -l.amount, l.entry_date from public.ledger_entries l where l.event_id = v_ev.id;

  update public.financial_events set status = 'reversed', reversed_at = now(), reversal_reason = p_reason where id = v_ev.id;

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

create or replace function public.reverse_card_purchase(p_id uuid, p_person uuid, p_reason text, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_pur public.card_purchases;
  v_ev record;
  v_count int := 0;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'reverse_card_purchase', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then perform app.raise_invalid('Informe o motivo do estorno.'); end if;
  select * into v_pur from public.card_purchases c where c.id = p_id and c.household_id = v_hh for update;
  if v_pur.id is null then perform app.raise_not_found('Compra não encontrada.'); end if;
  if v_pur.status = 'reversed' then perform app.raise_conflict('Esta compra já foi estornada.'); end if;

  perform set_config('app.card_reversal', 'on', true);
  for v_ev in select e.id from public.financial_events e where e.card_purchase_id = v_pur.id and e.status = 'confirmed' and e.kind = 'expense' loop
    perform app.reverse_event_internal(v_hh, v_ev.id, p_person, btrim(p_reason));
    v_count := v_count + 1;
  end loop;
  perform set_config('app.card_reversal', 'off', true);

  update public.card_purchases set status = 'reversed', reversal_reason = btrim(p_reason), reversed_at = now() where id = v_pur.id;
  perform app.audit(v_hh, p_person, 'reverse', 'card_purchase', v_pur.id, jsonb_build_object('installments', v_count, 'reason', p_reason));
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_pur.id, 'reversedInstallments', v_count));
end $$;

-- ---------- pagamento de fatura ----------
create or replace function public.pay_card_invoice(p_card uuid, p jsonb, p_idempotency_key text, p_request_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hh uuid := app.require_household();
  v_prev jsonb;
  v_card public.accounts;
  v_cash_kind text;
  v_amount numeric := (p ->> 'amount')::numeric;
  v_date date := (p ->> 'date')::date;
  v_month date := ((p ->> 'invoiceMonth') || '-01')::date;
  v_person uuid := (p ->> 'createdByPersonId')::uuid;
  v_cash uuid := (p ->> 'fromAccountId')::uuid;
  v_ev uuid;
  v_total numeric;
  v_paid numeric;
begin
  v_prev := app.idem_begin(v_hh, p_idempotency_key, 'pay_card_invoice', p_request_hash);
  if v_prev is not null then return v_prev; end if;
  perform app.assert_person(v_hh, v_person);
  if v_amount is null or v_amount <= 0 or v_amount <> round(v_amount, 2) then perform app.raise_invalid('Informe um valor maior que zero.'); end if;
  if v_date is null then perform app.raise_invalid('Informe a data do pagamento.'); end if;

  select * into v_card from public.accounts a where a.id = p_card and a.household_id = v_hh for update;
  if v_card.id is null or v_card.kind <> 'credit_card' then perform app.raise_not_found('Cartão não encontrado.'); end if;
  v_cash_kind := app.lock_account(v_hh, v_cash);
  if v_cash_kind <> 'cash' then perform app.raise_invalid('Pague a fatura a partir de uma conta disponível.'); end if;

  select coalesce(sum(e.amount), 0) into v_total from public.financial_events e
  where e.account_id = v_card.id and e.invoice_month = v_month and e.kind = 'expense' and e.status = 'confirmed';
  select coalesce(sum(e.amount), 0) into v_paid from public.financial_events e
  where e.counter_account_id = v_card.id and e.invoice_month = v_month and e.kind = 'card_payment' and e.status = 'confirmed';
  if v_total = 0 then perform app.raise_conflict('Esta fatura não tem lançamentos.'); end if;
  if v_paid + v_amount > v_total then
    perform app.raise_conflict('O valor é maior que o saldo da fatura: ' || to_char(v_total - v_paid, 'FM999G999G990D00') || '.');
  end if;

  insert into public.financial_events (household_id, kind, description, amount, event_date, competence, scope,
    account_id, counter_account_id, created_by_person_id, details, invoice_month)
  values (v_hh, 'card_payment', 'Fatura · ' || v_card.name || ' · ' || to_char(v_month, 'MM/YYYY'), v_amount, v_date, v_month, 'shared',
    v_cash, v_card.id, v_person, jsonb_build_object('source', 'card_invoice'), v_month)
  returning id into v_ev;
  insert into public.ledger_entries (household_id, event_id, account_id, amount, entry_date) values
    (v_hh, v_ev, v_cash, -v_amount, v_date),
    (v_hh, v_ev, v_card.id, v_amount, v_date);

  perform app.audit(v_hh, v_person, 'create', 'financial_event', v_ev, jsonb_build_object('kind', 'card_payment', 'invoice', to_char(v_month, 'YYYY-MM')));
  return app.idem_finish(v_hh, p_idempotency_key, jsonb_build_object('id', v_ev, 'remaining', (v_total - v_paid - v_amount)::text,
    'negativeBalance', app.account_balance(v_cash) < 0));
end $$;

-- ---------- leitura: faturas por mês ----------
create or replace function public.card_invoices(p_from text, p_to text, p_card uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with cards as (
    select a.id, a.name, a.closing_day, a.due_day from public.accounts a
    where a.kind = 'credit_card' and (p_card is null or a.id = p_card)
  ), months as (
    select c.*, m::date as month from cards c
    cross join generate_series((p_from || '-01')::date, (p_to || '-01')::date, interval '1 month') m
  ), totals as (
    select mo.id, mo.name, mo.month, (app.card_invoice_dates(mo.month, mo.closing_day, mo.due_day)).*,
      coalesce((select sum(e.amount) from public.financial_events e where e.account_id = mo.id and e.invoice_month = mo.month and e.kind = 'expense' and e.status = 'confirmed'), 0) as total,
      coalesce((select sum(e.amount) from public.financial_events e where e.counter_account_id = mo.id and e.invoice_month = mo.month and e.kind = 'card_payment' and e.status = 'confirmed'), 0) as paid,
      (select count(*) from public.financial_events e where e.account_id = mo.id and e.invoice_month = mo.month and e.kind = 'expense' and e.status = 'confirmed') as items
    from months mo
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'cardId', id, 'cardName', name, 'month', to_char(month, 'YYYY-MM'), 'closing', closing, 'due', due,
    'total', total::text, 'paid', paid::text, 'remaining', greatest(total - paid, 0)::text, 'items', items
  ) order by month, name), '[]'::jsonb) from totals
$$;
grant execute on function public.card_invoices(text, text, uuid) to authenticated;

-- ---------- views: colunas novas no FIM (compatível com a versão anterior) ----------
create or replace view public.v_transactions with (security_invoker = true) as
select e.id, e.household_id, e.kind, e.description, e.amount::text as amount, e.event_date,
  to_char(e.competence, 'YYYY-MM') as competence, e.category_id, c.name as category_name, c.icon as category_icon,
  e.scope, e.created_by_person_id, e.beneficiary_person_id, e.account_id, a.name as account_name,
  e.counter_account_id, a2.name as counter_account_name, e.status, e.reversal_reason, e.reversal_of,
  e.bill_occurrence_id, e.payroll_id, e.goal_id, e.details, e.created_at,
  e.card_purchase_id, e.installment_number, e.installment_count, to_char(e.invoice_month, 'YYYY-MM') as invoice_month,
  a.kind as account_kind
from public.financial_events e
left join public.categories c on c.id = e.category_id
left join public.accounts a on a.id = e.account_id
left join public.accounts a2 on a2.id = e.counter_account_id;

create or replace view public.v_accounts with (security_invoker = true) as
select a.id, a.household_id, a.name, a.kind, a.subtype, a.institution, a.indexer, a.liquidity, a.maturity_date, a.archived, a.created_at,
  coalesce(b.balance, 0)::text as balance,
  coalesce(b.balance_today, 0)::text as balance_today,
  coalesce(b.balance - b.valuation_total, 0)::text as net_contributed,
  coalesce(al.allocated, 0)::text as allocated,
  v.last_valuation_date,
  v.last_valuation_source,
  a.closing_day, a.due_day, a.credit_limit::text as credit_limit, a.brand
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

create view public.v_card_purchases with (security_invoker = true) as
select p.id, p.household_id, p.card_account_id, a.name as card_name, p.description, p.total_amount::text as total_amount, p.installments,
  p.purchase_date, to_char(p.first_invoice_month, 'YYYY-MM') as first_invoice_month, p.category_id, c.name as category_name, c.icon as category_icon,
  p.scope, p.created_by_person_id, p.status, p.reversal_reason, p.created_at
from public.card_purchases p
join public.accounts a on a.id = p.card_account_id
left join public.categories c on c.id = p.category_id;
grant select on public.v_card_purchases to authenticated;

revoke all on function public.create_credit_card(jsonb, text, text), public.create_card_purchase(jsonb, text, text),
  public.reverse_card_purchase(uuid, uuid, text, text, text), public.pay_card_invoice(uuid, jsonb, text, text) from public, anon;
grant execute on function public.create_credit_card(jsonb, text, text), public.create_card_purchase(jsonb, text, text),
  public.reverse_card_purchase(uuid, uuid, text, text, text), public.pay_card_invoice(uuid, jsonb, text, text) to authenticated;
