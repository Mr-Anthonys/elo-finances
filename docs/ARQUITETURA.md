# Arquitetura

## Visão geral

```
Navegador (React SPA) ──JWT──▶ elo-api (Worker Hono) ──JWT do usuário──▶ Supabase PostgREST/RPC (RLS)
       │                              │  └─ Cron diário ─ chave secreta ─▶ tabelas de mercado
       └── Supabase Auth (login, e-mail, recuperação; fluxo PKCE)       └─ BCB/SGS (URLs fixas)
```

- **elo-web** (Cloudflare Worker de assets estáticos): build do Vite com `not_found_handling: single-page-application`, então `/carteira` e `/salarios` abrem direto e após refresh. Cabeçalhos de segurança em `public/_headers`.
- **elo-api** (Cloudflare Worker): Hono. Sem estado em memória, sem timers, sem disco. `scheduled()` roda o job de mercado; a mesma rotina existe em `GET /api/internal/jobs/market-refresh` (Bearer `CRON_SECRET`).
- **Supabase**: Auth, PostgreSQL com RLS e RPCs transacionais.

## Decisões (e o porquê)

| Decisão | Motivo |
| --- | --- |
| Cloudflare em vez de Vercel | Pedido do usuário. Mapeamento em `PLANO_IMPLEMENTACAO.md`. |
| **Hono** em vez de Express | Express depende do modelo de servidor HTTP do Node; Hono roda nativamente em Workers e também em Node (testes chamam `app.request()` direto). A API REST e os contratos são os do prompt. |
| Dois Workers (web e API) | Mantém a separação do prompt (deploys e escalas independentes; CORS explícito por origem). |
| Regras financeiras em **RPCs PL/pgSQL** | Atomicidade real: trava de linha (`FOR UPDATE`), idempotência e efeitos compostos numa transação. Várias chamadas HTTP não dão atomicidade. |
| Cálculo de folha em **TypeScript** (`packages/shared/payroll`) | Tabelas versionadas com fonte e testes de borda; o resultado é gravado como snapshot imutável. |
| Dinheiro como string decimal | `numeric` no banco; views convertem para `::text` (PostgREST serializaria como número JSON e perderia precisão); decimal.js no TS. |
| Motor de orientações determinístico | Testável, explicável, sem depender de IA paga. |
| Rate limit via binding `ratelimits` do Cloudflare | Limite distribuído por usuário (não em memória da instância). Complementado pelos limites do Supabase Auth. |
| TypeScript 6.0.3 | typescript-eslint 8.74 ainda não suporta TS 7. |

## Conta compartilhada e autoria
- Um `auth.users` = um casal (`households.owner_user_id` único e imutável).
- Dois perfis internos (`household_people`, posição 1 e 2, UUID estável). Renomear preserva o histórico.
- Todo registro financeiro guarda `created_by_person_id` (**declarado**) e `auth_user_id` (o login compartilhado). Não há prova de identidade individual; a interface diz isso.
- "Pessoal" é classificação, não privacidade.

## Autenticação na API
1. O navegador envia `Authorization: Bearer <access_token>` do Supabase.
2. `requireAuth` valida com `auth.getClaims(token)` (assinatura via JWKS, emissor, expiração; em chave simétrica legada o SDK consulta o Auth). Exige `role = authenticated`.
3. Cria um cliente Supabase **por requisição** com a chave publishable + o JWT → toda consulta passa pela RLS.
4. A chave secreta só existe no job de mercado.

## Padrão de erros
`{ "error": { "code", "message", "correlationId", "fields?" } }` — 401 sessão inválida · 403 sem casal/permissão · 404 inexistente ou de outro casal (sem revelar) · 409 conflito/duplicidade/saldo · 422 validação · 429 limite · 500 genérico, sem stack. As RPCs lançam `SQLSTATE PTxxx`, que o PostgREST e a API traduzem para o HTTP correspondente.

## Idempotência
Escritas financeiras exigem `Idempotency-Key`. A API calcula `sha256(método + rota + corpo canônico)`; a RPC registra `(household_id, key)` em `operation_keys`. Repetição com o mesmo corpo devolve o resultado original (`replayed: true`); com corpo diferente, 409. Requisições concorrentes com a mesma chave são serializadas pela unicidade.

## Frontend
- `AuthProvider` (sessão; limpa o cache privado ao sair/trocar de usuário) → `PrefsProvider` (animação/privacidade salvas no servidor; `prefers-reduced-motion` vence) → rotas protegidas (`RequireAuth` → `RequireHousehold` → `AppShell`).
- Toda mutação financeira invalida as queries `['fin', …]` — totais atualizam sem recarregar.
- Páginas carregadas sob demanda (lazy), com fallback de carregamento.
- Carteira 3D: SVG original do protótipo com IDs de gradiente únicos (`useId`).

## Implantação
Ver `GUIA_CLOUDFLARE_GITHUB.md` e `OPERACAO_E_ROLLBACK.md`. Ambientes do Wrangler: padrão (dev), `staging`, `production`.
