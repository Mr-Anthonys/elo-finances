# Elo — Finanças a dois · contexto para o Claude Code

Especificação: `Prompt_Claude_Code_Elo_Producao.md` (visual: `prototipo/`). **Hospedagem: Cloudflare** (não Vercel — decisão do usuário).
Estado atual e próximo passo: `docs/STATUS_IMPLEMENTACAO.md`. Leia antes de começar.

## Estrutura
- `packages/shared` — dinheiro (decimal.js, strings "1234.56"), datas/feriados/5º dia útil, folha (INSS/IRRF versionados), schemas Zod, motor de orientações, DTOs, `types/database.ts` (gerado).
- `apps/api` — Worker Hono (`src/index.ts` exporta `fetch` + `scheduled`). Rotas em `src/routes`, job em `src/jobs`, serviços em `src/services`.
- `apps/web` — React 19 + Vite + React Router 8 + TanStack Query + RHF/Zod + Recharts. CSS do protótipo intocado em `src/styles/prototype.css`; extensões em `app.css`.
- `supabase/migrations` — schema, RLS e RPCs. `supabase/tests` — pgTAP.
- `tests/e2e` — Playwright (Chrome local; Chromium no CI).

## Comandos
```
pnpm install
pnpm db:start            # Supabase local nas portas 553xx (543xx é de outro projeto do usuário — não tocar)
pnpm env:local           # gera apps/api/.dev.vars e apps/web/.env.local
pnpm dev                 # API :4000 (wrangler dev) + web :5173
pnpm seed:demo           # conta de demonstração isolada (só local/homologação)
pnpm lint && pnpm typecheck
pnpm --filter @elo/shared test
pnpm --filter @elo/api test && pnpm --filter @elo/api test:integration   # integração exige Supabase local
pnpm db:test             # pgTAP
pnpm test:e2e            # exige pnpm dev rodando
pnpm db:types            # após mudar schema
```

## Regras de integridade (não quebrar)
- Dinheiro: `numeric` no banco, **string** na API, decimal.js no TS. Views expõem `::text`. Nunca `Number` para cálculo.
- Saldo = soma de `ledger_entries`. Não existe saldo editável. Toda operação = 1 evento + lançamentos.
- Livro-razão (`financial_events`, `ledger_entries`, `goal_allocations`, ocorrências, folhas) só muda por RPC `SECURITY DEFINER` com `search_path=''`, `app.require_household()`, filtro explícito por `household_id`.
- Escrita financeira exige `Idempotency-Key` (mesma chave + payload diferente = 409) e `createdByPersonId`.
- FKs compostas `(household_id, id)` em toda referência. Nunca confiar em `household_id` vindo do cliente.
- Estorno espelha lançamentos na data original; edição financeira = estorno + novo evento.
- Competência ≠ data de caixa. FGTS nunca entra em líquido nem disponível. Metas não somam patrimônio.
- Sem tabela INSS/IRRF vigente → pedir holerite. Nunca reutilizar tabela de outro ano.
- Chave `sb_secret_` só no job de mercado. Nada secreto em `VITE_*`.
- Mudança de schema = **nova migração** (não editar migrações já aplicadas em produção).
- Testes de mercado usam relógio fictício (2031) e limpam o que criam.

## Armadilhas conhecidas
- SGS 432 (Meta Selic) publica datas futuras: buscar por intervalo até hoje.
- CLI Supabase v3: `db push` é **local por padrão** — use `--remote=<ref>`; no CI exige `--yes` (sem terminal).
- pnpm 12: builds nativos em `allowBuilds` no `pnpm-workspace.yaml`.
- `.screen-reader` dentro de tabela precisa de ancestral posicionado (`.table-wrapper{position:relative}`).
