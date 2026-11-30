# elo. — Finanças a dois

Aplicação web de organização financeira para casais: **um acesso compartilhado, duas pessoas** identificadas em cada registro.
Visão geral, lançamentos, carteira, contas fixas, salários (CLT com INSS/IRRF/FGTS), planos, orientações com dados do Banco Central e configurações do casal.

| Camada | Tecnologia | Hospedagem |
| --- | --- | --- |
| Frontend | React 19 + TypeScript + Vite | Cloudflare Worker `elo-web` (assets estáticos, modo SPA) |
| API | Hono + TypeScript (REST `/api/v1`) | Cloudflare Worker `elo-api` + Cron Trigger |
| Dados/Auth | Supabase (PostgreSQL, Auth, RLS) | Supabase |
| CI/CD | GitHub Actions + Wrangler | — |

## Requisitos
- Node.js **24** LTS (`.nvmrc`) e **pnpm 12** (`corepack enable` ou instalação do pnpm)
- Docker Desktop (para o Supabase local)
- Google Chrome (para o E2E local)

## Rodar localmente

PowerShell ou bash (os comandos são os mesmos):

```bash
pnpm install
pnpm db:start        # Supabase local: API 127.0.0.1:55321 · Studio 55323 · Mailpit 55324
pnpm env:local       # cria apps/api/.dev.vars e apps/web/.env.local com as chaves LOCAIS
pnpm dev             # API em http://127.0.0.1:4000 e app em http://localhost:5173
```

Abra http://localhost:5173, crie a conta do casal e confirme pelo e-mail que aparece no **Mailpit** (http://127.0.0.1:55324).
Para explorar com dados sintéticos: `pnpm seed:demo` (cria uma conta de demonstração separada e imprime o login).

## Testes

```bash
pnpm lint && pnpm typecheck
pnpm --filter @elo/shared test            # domínio
pnpm --filter @elo/api test               # unitários da API
pnpm --filter @elo/api test:integration   # API + banco real + RLS (Supabase local ligado)
pnpm db:test                              # pgTAP
pnpm test:e2e                             # Playwright (com pnpm dev rodando)
```

Resultados e limitações: [`docs/TESTES_E_VALIDACAO.md`](docs/TESTES_E_VALIDACAO.md).

## Documentação
- [Arquitetura](docs/ARQUITETURA.md) · [Banco e RLS](docs/BANCO_E_RLS.md) · [Regras financeiras](docs/REGRAS_FINANCEIRAS.md)
- [Variáveis de ambiente](docs/VARIAVEIS_AMBIENTE.md) · [Guia Supabase](docs/GUIA_SUPABASE.md) · [Guia Cloudflare + GitHub](docs/GUIA_CLOUDFLARE_GITHUB.md)
- [Mercado e orientações](docs/MERCADO_E_INSIGHTS.md) · [Operação e rollback](docs/OPERACAO_E_ROLLBACK.md) · [Status](docs/STATUS_IMPLEMENTACAO.md)

## Publicação
Push em `main` executa `.github/workflows/deploy-production.yml`: validações → migrações → API → frontend → smoke checks.
A configuração inicial (projetos, segredos e URLs) está no [Guia Cloudflare + GitHub](docs/GUIA_CLOUDFLARE_GITHUB.md).
