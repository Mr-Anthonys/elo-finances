# Plano de implementação — Elo

> Fonte da especificação: `Prompt_Claude_Code_Elo_Producao.md` (raiz) + `prototipo/`.
> **Mudança decidida pelo usuário (26/11/2026): a hospedagem passou de Vercel para Cloudflare.**
> Onde o prompt fala em Vercel, vale o equivalente Cloudflare descrito em `docs/ARQUITETURA.md`.

## Adaptação Vercel → Cloudflare

| Prompt (Vercel) | Implementação (Cloudflare) |
| --- | --- |
| Projeto `elo-web` (Vite) | Worker `elo-web` com *static assets* e `not_found_handling: single-page-application` |
| Projeto `elo-api` (Express) | Worker `elo-api` com **Hono** (framework nativo de Workers; também roda em Node nos testes) |
| `crons` da Vercel | Cron Trigger do Worker (`scheduled` handler) + rota HTTP `/api/internal/jobs/market-refresh` protegida por `CRON_SECRET` |
| `vercel deploy --prebuilt --prod` | `wrangler deploy` via GitHub Actions (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) |
| Desativar deploy Git nativo | Não conectar *Workers Builds* aos repositórios (deploy só pelo workflow) |
| Previews | `wrangler versions upload` (URLs de preview) apontando para Supabase de homologação |

## Etapas

1. **Inspeção e preparação** — monorepo pnpm (`apps/web`, `apps/api`, `packages/shared`, `supabase/`), versões fixadas, scripts portáveis.
2. **Banco, RLS e autenticação** — migrações (casal, pessoas, contas, eventos + lançamentos, recorrências, folhas, metas/alocações, mercado, auditoria), RLS com FKs compostas por `household_id`, RPCs `security invoker` atômicas e idempotentes, onboarding atômico. Testes de RLS com dois casais.
3. **Layout React fiel** — porta do CSS do protótipo como tokens + componentes; AppShell, Sidebar, Topbar, MonthPicker, CoupleFilter, cartões, AnimatedWallet (SVG original, IDs únicos), modal acessível, MoneyInput.
4. **Financeiro principal** — contas, saldo inicial datado, lançamentos (CRUD/estorno), filtros, paginação, CSV, transferências/aportes/resgates, dashboard real.
5. **Contas fixas e salários** — ocorrências por competência idempotentes, pagamento atômico, folhas com snapshot, INSS/IRRF por tabela versionada, 5º dia útil com sábado e feriados, recebimento idempotente.
6. **Carteira e metas** — reavaliação com histórico, alocações sem dupla contagem, "Guardar" com duas modalidades, simulação transparente.
7. **Mercado e insights** — BCB/SGS com cache compartilhado, job autenticado, motor de regras determinístico e explicável.
8. **Validação e documentação** — Vitest (domínio, API, RLS), Playwright (jornada), responsividade, acessibilidade.
9. **Deploy e automação** — workflows `ci.yml` e `deploy-production.yml`, guias Supabase e Cloudflare/GitHub.

## Dependências externas (solicitadas só quando necessárias)

- Docker Desktop ativo para Supabase local (etapa 2/8).
- Projeto Supabase de produção (e homologação) — etapa 9.
- Conta Cloudflare + token de API — etapa 9.
- Repositório GitHub com segredos — etapa 9.
