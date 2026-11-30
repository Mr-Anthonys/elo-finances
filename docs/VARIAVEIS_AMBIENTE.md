# Variáveis de ambiente

**Pública** = pode ir para o navegador. Toda `VITE_*` é embutida no bundle — nunca coloque segredo nela.

## Frontend — `apps/web` (Worker `elo-web`)

| Variável | Pública | Local (`apps/web/.env.local`) | Produção (GitHub → Environment `production` → **Variables**) |
| --- | --- | --- | --- |
| `VITE_APP_ENV` | sim | `development` | fixo `production` no workflow |
| `VITE_APP_URL` | sim | `http://localhost:5173` | `PROD_WEB_URL` (ex.: `https://elo-web.<subdominio>.workers.dev`) |
| `VITE_API_URL` | sim | `http://127.0.0.1:4000` | `PROD_API_URL` (ex.: `https://elo-api.<subdominio>.workers.dev`) |
| `VITE_SUPABASE_URL` | sim | `http://127.0.0.1:55321` | `SUPABASE_PRODUCTION_URL` (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | sim | gerada por `pnpm env:local` | `SUPABASE_PRODUCTION_PUBLISHABLE_KEY` (`sb_publishable_…`) |
| `VITE_ENABLE_DEMO` | sim | `true` | fixo `false` no workflow |

## API — `apps/api` (Worker `elo-api`)

| Variável | Pública | Local (`apps/api/.dev.vars`) | Produção |
| --- | --- | --- | --- |
| `APP_ENV` | sim | `development` | `wrangler.jsonc` → `env.production.vars` |
| `APP_TIMEZONE` | sim | `America/Sao_Paulo` | idem |
| `MARKET_SYNC_ENABLED` | sim | `true` (para testar o job) | `true` só em produção; `false` em staging |
| `WEB_ORIGINS` | sim | `http://localhost:5173,…` | `--var` no deploy ← `PROD_WEB_URL` |
| `SUPABASE_URL` | sim | `http://127.0.0.1:55321` | `--var` ← `SUPABASE_PRODUCTION_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | sim | local | `--var` ← `SUPABASE_PRODUCTION_PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | **não** | local (`sb_secret_…` da CLI) | `wrangler secret bulk` ← secret `SUPABASE_PRODUCTION_SECRET_KEY` |
| `CRON_SECRET` | **não** | gerado (64 hex) | `wrangler secret bulk` ← secret `CRON_SECRET_PRODUCTION` (≥ 32 caracteres) |
| `RATE_LIMITER` | binding | `wrangler.jsonc` | `wrangler.jsonc` |

`apps/api/.env.example` lista as mesmas chaves (o Wrangler lê `.dev.vars`). `PORT` e `NODE_ENV` do prompt não se aplicam a Workers (a porta local é `--port 4000`).

## GitHub (Settings → Environments → `production`)

**Secrets**

| Nome | Origem |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → modelo "Edit Cloudflare Workers" |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages → Account details (barra lateral) |
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
| `SUPABASE_PRODUCTION_PROJECT_REF` | Supabase → Project Settings → General → Project ID |
| `SUPABASE_PRODUCTION_DB_PASSWORD` | senha do banco definida na criação do projeto |
| `SUPABASE_PRODUCTION_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret keys (`sb_secret_…`) |
| `CRON_SECRET_PRODUCTION` | gere localmente: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

**Variables** (públicas): `SUPABASE_PRODUCTION_URL`, `SUPABASE_PRODUCTION_PUBLISHABLE_KEY` (obrigatórias); `PROD_WEB_URL`, `PROD_API_URL` (**opcionais** — sem elas, o job `urls` do workflow deriva `https://elo-web.<subdominio>.workers.dev` e `https://elo-api.<subdominio>.workers.dev` pela API da Cloudflare; defina-as só ao usar domínio próprio).

Homologação (se usada): Environment `staging` com valores **próprios** e projeto Supabase separado — nunca os de produção.

## Nunca versionar
`.env*` (exceto `.env.example`), `.dev.vars`, `.wrangler/`, `supabase/.temp`, dumps, tokens. Já cobertos pelo `.gitignore`. O CI verifica o bundle com `scripts/check-bundle-secrets.mjs` (padrões + valores reais dos segredos).
