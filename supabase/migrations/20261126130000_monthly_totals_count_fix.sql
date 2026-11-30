-- Um mês só conta como "com dados" para as orientações quando tem receitas ou
-- despesas confirmadas. Saldos iniciais, aportes e reavaliações não descrevem o
-- orçamento do casal e não devem liberar diagnósticos.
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
      count(*) filter (where e.kind in ('income', 'expense')) as n
    from public.financial_events e left join public.categories c on c.id = e.category_id
    where e.status = 'confirmed' and e.event_date >= m::date and e.event_date < (m + interval '1 month')::date
  ) t on true
$$;
