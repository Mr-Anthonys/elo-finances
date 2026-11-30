# Testes e validação

Execução completa em **26/11/2026**, Windows 11, Node 24.18, Supabase local (CLI 3.4.0, Postgres 17), Chrome instalado:

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | ✅ sem erros |
| `pnpm typecheck` | ✅ shared, api, web |
| `pnpm --filter @elo/shared test` | ✅ **37/37** |
| `apps/api: vitest run test/unit test/integration` | ✅ **62/62** (4 arquivos) |
| `pnpm db:test` (pgTAP) | ✅ **6/6** |
| `supabase db reset` (banco vazio) + `migration up` (incremental) | ✅ 8 migrações |
| `vite build` + `check-bundle-secrets` (com valores reais da chave secreta e do CRON_SECRET) | ✅ nenhum segredo |
| `wrangler deploy --dry-run --env production` (API e web) | ✅ |
| `pnpm test:e2e` (Playwright, Chrome) | ✅ **13/13** |
| Job de mercado real via `wrangler dev` contra o BCB | ✅ Selic 13,75% (ref. 26/11/2026), CDI 13,65%, IPCA 12m 4,63% |

## Cobertura dos 20 itens obrigatórios do prompt

| # | Item | Onde |
| --- | --- | --- |
| 1 | Dois casais isolados (acesso direto, IDs forjados, RPCs, filtros) | `apps/api/test/integration/rls.test.ts`, pgTAP |
| 2 | Sessão inválida/expirada não lê nem escreve | `rls.test.ts › sessão` (sem token, assinatura adulterada, expirado, chave publishable) |
| 3 | Quem inclui obrigatório; perfil de outro casal recusado | `rls.test.ts`, E2E jornada (erro na UI sem pessoa) |
| 4 | Receita/despesa altera saldo uma vez (retry idempotente) | `finance.test.ts › receitas e despesas` |
| 5 | Transferência/aporte/resgate sem duplicar receita/despesa/patrimônio | `finance.test.ts › transferências` |
| 6 | Alocar dinheiro investido não reduz disponível nem cria investimento | `finance.test.ts › metas` |
| 7 | Recorrência sem duplicar; 28/29/30/31; bissexto; pagamento em outro mês | `finance.test.ts › contas fixas`, `shared/test/dates.test.ts` |
| 8 | Pagamentos simultâneos não duplicam despesa | `finance.test.ts › contas fixas` (Promise.all → 201 + 409) |
| 9 | Recebimento salarial idempotente, no mês da data efetiva | `finance.test.ts › salários` |
| 10 | FGTS não reduz líquido nem entra no disponível | `shared/test/payroll.test.ts`, `finance.test.ts`, E2E |
| 11 | INSS/IRRF nas faixas; sem tabela não inventa | `shared/test/payroll.test.ts` (valores calculados à mão) |
| 12 | 5º dia útil com sábado, domingo, feriados nacionais/locais, dezembro→janeiro | `shared/test/dates.test.ts`, `finance.test.ts › salários` |
| 13 | Mudança de salário/regra não reescreve histórico | `finance.test.ts` (contrato e regra de conta fixa) |
| 14 | Estorno recalcula saldo, pendências e metas | `finance.test.ts` (conta fixa volta a pendente; meta desfeita) |
| 15 | Aportes concorrentes não gastam o mesmo saldo | `finance.test.ts › aportes concorrentes` |
| 16 | Falha da fonte preserva o dado e informa referência | `market.test.ts` (relógio fictício 2031 + limpeza) |
| 17 | Insights explicam dados e não diagnosticam sem contexto | `shared/test/insights.test.ts`, `finance.test.ts › orientações` |
| 18 | Reload/segundo dispositivo usam o mesmo banco | E2E `experience.spec.ts › segundo dispositivo`; jornada (sair/entrar) |
| 19 | CSV: filtros, centavos, proteção contra fórmulas | `finance.test.ts › exportação CSV`, `test/unit/market.test.ts › CSV` |
| 20 | Rotas SPA, responsividade, teclado, vazio/erro, movimento reduzido | E2E `responsive.spec.ts` (1440/1280/768/390/360 em 8 rotas), `experience.spec.ts` |

Também validado: cenário sintético do protótipo (saldo **8.420**, investimentos **44.500**, patrimônio **52.920** sem somar metas), jornada E2E completa (cadastro com e-mail real no Mailpit → onboarding → receita/despesa → conta fixa paga → salário → aporte → meta → sair/entrar).

## Problemas encontrados pelos testes e corrigidos
- SGS 432 devolve datas futuras → "últimos N" sem valor vigente (descoberto só na chamada real).
- Testes de mercado deixavam dados fictícios no cache → relógio fictício + limpeza.
- Gatilho bloqueava `is_demo` para a chave de serviço; seed ignorava o erro.
- `.screen-reader` absoluto dentro de tabela gerava rolagem horizontal no celular; cartões de estatística vazavam 1 px a 360 px.
- `monthly_totals` contava saldo inicial como mês com dados (liberava diagnóstico indevido).

## Limitações reais
- E2E roda localmente com o Chrome instalado; no CI usa o Chromium do Playwright (instalado no workflow). O CI do GitHub **ainda não foi executado** (repositório remoto não existe).
- Nada foi publicado: deploy, migrações remotas, SMTP e Cron em produção dependem dos acessos (ver `STATUS_IMPLEMENTACAO.md`).
- Testes visuais são por inspeção de capturas, sem comparação automática de pixels.
- Tabelas INSS/IRRF existem só para 2026; 2027 pede holerite até serem cadastradas.
