-- Guardas estruturais de segurança (pgTAP). Rodar: pnpm db:test
begin;
select plan(6);

-- 1. Toda tabela do schema public tem RLS ligada.
select is(
  (select count(*)::int from pg_tables t join pg_class c on c.relname = t.tablename and c.relnamespace = 'public'::regnamespace
   where t.schemaname = 'public' and not c.relrowsecurity),
  0, 'todas as tabelas públicas têm RLS habilitada');

-- 2. Nenhuma view pública roda com privilégios do dono (todas security_invoker).
select is(
  (select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
   and not coalesce((select bool_or(o = 'security_invoker=true') from unnest(c.reloptions) o), false)),
  0, 'todas as views públicas são security_invoker');

-- 3. Toda função SECURITY DEFINER fixa search_path.
select is(
  (select count(*)::int from pg_proc p where p.pronamespace in ('public'::regnamespace, 'app'::regnamespace)
   and p.prosecdef and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)),
  0, 'funções SECURITY DEFINER têm search_path fixo');

-- 4. anon não executa RPCs de escrita.
select ok(not has_function_privilege('anon', 'public.create_transaction(jsonb,text,text)', 'execute'), 'anon não executa create_transaction');

-- 5. authenticated não escreve diretamente no livro-razão.
select ok(not has_table_privilege('authenticated', 'public.ledger_entries', 'insert'), 'authenticated não insere em ledger_entries');
select ok(not has_table_privilege('authenticated', 'public.financial_events', 'update'), 'authenticated não altera financial_events');

select * from finish();
rollback;
