# Banco de dados e RLS

## Migrações (`supabase/migrations`, aplicadas em ordem)

| Arquivo | Conteúdo |
| --- | --- |
| `…120000_core.sql` | schema `app`, erros `PTxxx`, `households`, `household_people`, `categories`, `accounts`, `household_holidays`, `operation_keys` (idempotência), `audit_log`, funções de contexto, gatilhos de guarda e auditoria, RLS e privilégios de coluna |
| `…120100_ledger.sql` | `financial_events`, `ledger_entries`, saldos, `post_event`, RPCs `create_transaction`, `update_transaction`, `reverse_transaction`, `create_account`, `record_valuation` |
| `…120200_bills.sql` | `bill_rules`, `bill_occurrences`, `ensure_bill_occurrences`, `create/update_bill_rule`, `update_bill_occurrence`, `pay_bill_occurrence` |
| `…120300_payroll.sql` | `salary_contracts`, `payrolls`, `save_salary_contract`, `save_payroll`, `receive_payroll`, `cancel_payroll` |
| `…120400_goals.sql` | `goals`, `goal_allocations`, `allocate_goal`, gancho final de estorno `app.after_reverse` |
| `…120500_market.sql` | `market_series` (catálogo conferido), `market_observations`, `market_sync_runs`, `v_market_latest` |
| `…120600_read_and_onboarding.sql` | views de leitura com dinheiro em texto, `dashboard_summary`, `monthly_totals`, `complete_onboarding` |
| `…130000_monthly_totals_count_fix.sql` | mês só conta como "com dados" quando há receitas/despesas |
| `20261203120000_anticipate_installments.sql` | antecipar as últimas parcelas para a fatura atual (`anticipate_card_installments`), com desconto opcional |
| `20261202120000_delete_bills.sql` | exclusão de contas fixas (`delete_bill`): só o mês ou daqui em diante; `bill_rules.deleted_at`; pagas preservadas |
| `20261201120000_credit_cards.sql` | cartões (contas de passivo), `card_purchases`, parcelas e pagamento de fatura (`card_payment`), regra de datas em SQL, `card_invoices`, `v_card_purchases` |

Regra: mudança de schema = **nova migração**. Nunca editar migração já aplicada em produção.

## Entidades e relações

```
auth.users 1─1 households 1─2 household_people
households 1─N categories, accounts, household_holidays, goals, bill_rules, salary_contracts
financial_events 1─N ledger_entries ─N─1 accounts
financial_events ─0..1─ bill_occurrences / payrolls / goals   (vínculos do evento)
bill_rules 1─N bill_occurrences   (unique rule_id+competence)
salary_contracts 1─N payrolls      (um ativo por pessoa; uma folha não cancelada por pessoa+competência)
goals 1─N goal_allocations ─N─1 accounts
```

Toda tabela privada tem `household_id` e `unique (household_id, id)`. Toda referência usa **FK composta** `(household_id, x_id) → tabela(household_id, id)`: é impossível apontar para um registro de outro casal, inclusive por escrita direta na Data API.

## Políticas RLS

Padrão: `household_id = (select app.current_household_id())`, onde `current_household_id()` lê `households` filtrando `owner_user_id = auth.uid()`.

| Tabela | authenticated pode | Observação |
| --- | --- | --- |
| households | SELECT; UPDATE de `name, city, state, preferences` | sem INSERT (só onboarding), sem DELETE; `owner_user_id`/`is_demo`/`start_date` protegidos por gatilho |
| household_people | SELECT; UPDATE de `name` | posição e casal imutáveis |
| categories, household_holidays | SELECT/INSERT/UPDATE/DELETE | `with check` impede mover para outro casal |
| accounts | SELECT; UPDATE de metadados | criação via RPC (saldo inicial) |
| goals | SELECT/INSERT/UPDATE | sem DELETE (arquivar preserva histórico) |
| financial_events, ledger_entries, goal_allocations, bill_*, salary_contracts, payrolls | **somente SELECT** | escrita só por RPC |
| operation_keys | nada | uso interno das RPCs |
| audit_log | SELECT | inserção só por função/gatilho |
| market_* | SELECT | escrita só com chave secreta (job) |

`anon` não tem privilégio em nenhuma tabela privada nem EXECUTE nas RPCs.

## Funções SECURITY DEFINER (por que e como)
Necessárias para escrever no livro-razão, que não tem política de escrita. Todas:
- `set search_path = ''` e objetos qualificados (`public.`, `app.`);
- começam com `app.require_household()` (falha sem `auth.uid()` ou sem casal) e filtram `household_id` explicitamente — RLS não se aplica ao dono da função;
- validam pessoas (`app.assert_person`), contas (`app.lock_account`, com `FOR UPDATE`) e categorias do mesmo casal;
- `REVOKE ALL … FROM public, anon` e `GRANT EXECUTE … TO authenticated`.

Leituras (`dashboard_summary`, `monthly_totals`, views `v_*`) são **SECURITY INVOKER** — RLS das tabelas base se aplica. O teste pgTAP `supabase/tests/rls_structure.test.sql` garante: RLS em todas as tabelas, views `security_invoker`, `search_path` fixo em funções definer, sem EXECUTE para anon e sem escrita direta no razão.

## Como validar o isolamento
- `pnpm --filter @elo/api test:integration` cria **dois casais reais** e verifica: leitura de cada tabela/view só do próprio casal; IDs forjados → 404; conta/pessoa de outro casal → 404/422; INSERT direto no razão negado; mover categoria/casal negado; RPCs de leitura isoladas; anon sem acesso; token adulterado/expirado/chave publishable → 401.
- `pnpm db:test` (pgTAP) para as garantias estruturais.
- Em produção, repetir o roteiro do `GUIA_SUPABASE.md` §6 com duas contas de teste.
