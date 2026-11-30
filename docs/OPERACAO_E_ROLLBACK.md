# Operação e rollback

## Logs
- **API**: Cloudflare → Workers & Pages → `elo-api` → **Observability/Logs** (`observability.enabled` no `wrangler.jsonc`). Cada requisição gera uma linha JSON `{correlationId, method, route, status, ms}` — sem token, corpo ou valores. Erros 500 registram só a mensagem técnica.
- O `correlationId` volta ao usuário nas mensagens de erro e no cabeçalho `X-Request-Id`: peça-o para localizar a linha no log.
- Tempo real: `pnpm --filter @elo/api exec wrangler tail --env production`.
- **Banco**: Supabase → Logs (Postgres/Auth/API). Auditoria de negócio: tabela `audit_log` (ação, entidade, pessoa declarada, antes/depois).

## Job de mercado
- Último estado: `select * from market_sync_runs order by id desc limit 5;` (SQL Editor) ou a tabela "Indicadores de referência" em Insights.
- `failed`/`partial`: o último dado válido continua sendo exibido. Rode o job manualmente (GUIA_CLOUDFLARE_GITHUB §6). Se o BCB mudar formato, o parser rejeita (não grava lixo) — ajuste `apps/api/src/services/market.ts`.
- Cron que não dispara: confira **Settings → Triggers** do `elo-api` e o plano.

## Rollback da aplicação
- **Worker**: Cloudflare → Worker → **Deployments → versão anterior → Rollback**, ou `pnpm --filter @elo/api exec wrangler rollback --env production` (idem `@elo/web`).
- **Código**: `git revert <sha>` + push em `main` (o pipeline revalida e publica).
- ⚠️ **Rollback de código não desfaz migrações.** As migrações são compatíveis com a versão anterior (aditivas). Antes de qualquer migração destrutiva (remover coluna/tabela, mudar tipo): (1) backup lógico (`supabase db dump --remote=<REF> -f backup.sql`), (2) publicar primeiro o código que não usa mais o objeto, (3) só então a migração de remoção, em deploy separado.

## Backup e restauração
- Use a política de backups/PITR do plano Supabase (Database → Backups). Teste uma restauração em projeto de homologação periodicamente.
- Dados de um casal: o próprio casal exporta em **Nosso espaço → Nossos dados** (JSON) e em Lançamentos (CSV).

## Incidentes comuns
| Situação | O que fazer |
| --- | --- |
| Deploy falhou em `migrate` | nada foi publicado; corrija e faça novo push |
| Falhou em `deploy-web` após `deploy-api` | a API nova é compatível com o front anterior; corrija e reexecute o workflow |
| Saldo "estranho" relatado | verifique `audit_log` e estornos; saldos são soma de `ledger_entries` (nunca editados à mão) |
| Pagamento duplicado alegado | `bill_occurrences` tem um `payment_event_id`; pagamentos repetidos retornam 409 |
| Segredo vazado | gire em Supabase/Cloudflare/GitHub, atualize o secret e reexecute o deploy (o workflow regrava os segredos do Worker) |

## Rotina recomendada
- Semanal: olhar `market_sync_runs` e erros 5xx.
- A cada novo ano: cadastrar as tabelas INSS/IRRF vigentes em `packages/shared/src/payroll/tables.ts` com fonte, data de conferência e testes de borda. Até isso, o app pede os valores do holerite.
