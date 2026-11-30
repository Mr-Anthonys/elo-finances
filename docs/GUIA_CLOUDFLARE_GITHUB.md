# Guia Cloudflare + GitHub (deploy automático)

Resultado final: **push/merge em `main` → validações → migrações Supabase → API → frontend → smoke checks**, sem deploy manual.

> Confira os limites do plano Cloudflare contratado (requisições/dia, Cron Triggers, CPU por requisição). Nada aqui presume gratuidade.

## 1. Repositório GitHub
1. Crie o repositório (privado recomendado) e envie o código: `git remote add origin …` · `git push -u origin main`.
2. **Settings → Environments → New environment** → `production`. (Opcional: `staging`.) Sem "Required reviewers": a automação deve seguir sozinha após passar nas validações.

## 2. Cloudflare — token e conta
1. **My Profile → API Tokens → Create Token → modelo "Edit Cloudflare Workers"**. Restrinja à sua conta. Copie o token → secret `CLOUDFLARE_API_TOKEN` (environment `production`).
2. **Workers & Pages → Overview → Account details → Account ID** → secret `CLOUDFLARE_ACCOUNT_ID`.
3. **Workers & Pages → Settings → subdomínio `workers.dev`**: anote `<subdominio>`. As URLs serão:
   - API: `https://elo-api.<subdominio>.workers.dev` → variável `PROD_API_URL`
   - Web: `https://elo-web.<subdominio>.workers.dev` → variável `PROD_WEB_URL`
   (Com domínio próprio: adicione *Custom Domains* nos dois Workers e use essas URLs nas variáveis.)

## 3. Evitar dependência circular de URLs
As URLs `workers.dev` são previsíveis pelo nome do Worker. O job `urls` do workflow as descobre sozinho pela API da Cloudflare (subdomínio da conta) quando `PROD_WEB_URL`/`PROD_API_URL` não estão definidas, e o Summary do deploy mostra os valores exatos para colocar no Supabase. Ordem:
1. Variáveis/segredos no GitHub (tabela em `VARIAVEIS_AMBIENTE.md`).
2. Supabase de produção configurado (`GUIA_SUPABASE.md` §1–3) com Site URL = `PROD_WEB_URL`.
3. Primeiro push em `main` (ou **Actions → Deploy produção → Run workflow**).

## 4. Um único caminho de produção
- **Não** conecte os Workers ao **Workers Builds** (Workers & Pages → Worker → Settings → Build → deixe sem repositório). Se já estiver conectado, clique **Disconnect**. O workflow do GitHub é o único que publica, garantindo migração antes da aplicação.
- O workflow usa `concurrency: production` com `cancel-in-progress: false`: deploys ficam em fila e nenhuma migração é interrompida.

## 5. O que o workflow faz (`.github/workflows/deploy-production.yml`)
1. `verify`: reaproveita **o mesmo** `ci.yml` (lint, typecheck, testes de domínio, Supabase local, pgTAP, integração/RLS com dois casais, tipos gerados, build, varredura de segredos, dry-run dos Workers, E2E Playwright).
2. `migrate`: confere que `SUPABASE_PRODUCTION_URL` pertence ao `SUPABASE_PRODUCTION_PROJECT_REF`, mostra o plano (`db push --dry-run`) e aplica. Falha interrompe tudo.
3. `deploy-api`: envia segredos (`wrangler secret bulk`), publica com `--var` das URLs/chaves públicas, verifica `/health` (env=production), 401 nas rotas protegidas e no job, e CORS (aceita só a origem do frontend).
4. `deploy-web`: build com valores públicos de produção, varredura de segredos **incluindo os valores reais**, publica e confere `/`, `/carteira`, `/salarios`, `/entrar` (fallback SPA).
5. Resumo com SHA e URLs em **Actions → execução → Summary**.

## 6. Rotina de mercado (Cron Trigger)
- Definida em `apps/api/wrangler.jsonc` → `env.production.triggers.crons = ["0 10 * * *"]` = **10:00 UTC = 07:00 em São Paulo** (UTC−3, sem horário de verão).
- Staging tem `crons: []` e `MARKET_SYNC_ENABLED=false`: previews nunca sincronizam nem escrevem em bases alheias.
- Ver execuções: **Workers & Pages → elo-api → Settings → Trigger Events / Logs (Observability)**.
- Teste manual do caminho publicado:
  ```bash
  curl -H "Authorization: Bearer <CRON_SECRET_PRODUCTION>" https://elo-api.<subdominio>.workers.dev/api/internal/jobs/market-refresh
  ```
  PowerShell: `Invoke-RestMethod -Headers @{ Authorization = "Bearer <CRON_SECRET_PRODUCTION>" } -Uri https://elo-api.<subdominio>.workers.dev/api/internal/jobs/market-refresh`

## 7. Previews / homologação (opcional)
- Ambiente Wrangler `staging` (`elo-api-staging`, `elo-web-staging`) com `preview_urls: true`.
- Use um projeto Supabase de homologação e um environment `staging` no GitHub com valores próprios. **Nunca** aponte staging para a API ou o banco de produção.
- Upload de versão sem promover: `pnpm --filter @elo/api exec wrangler versions upload --env staging`.

## 8. Comprovar o fluxo automático
1. Faça um commit pequeno (ex.: texto de rodapé) e dê push em `main`.
2. **Actions → Deploy produção**: os 5 jobs devem ficar verdes.
3. Confira no Summary o SHA e abra `PROD_WEB_URL`.
4. Confirme que não houve um segundo deploy (Cloudflare → elo-web → Deployments mostra só versões com a mensagem `deploy <sha>`).

## Solução de problemas
| Sintoma | Causa provável | Ação |
| --- | --- | --- |
| `migrate` falha em "Conferir o projeto" | URL e ref de projetos diferentes | corrija `SUPABASE_PRODUCTION_URL` ou o secret do ref |
| `Authentication error [code: 10000]` no deploy | token sem permissão de Workers ou conta errada | recrie o token com o modelo "Edit Cloudflare Workers"; confira o Account ID |
| Front abre mas API dá erro de CORS | `PROD_WEB_URL` diferente da origem real (barra final, domínio) | ajuste a variável (sem `/` no fim) e rode o workflow de novo |
| Login funciona, link de confirmação cai na página errada | Site URL / Redirect URLs | `GUIA_SUPABASE.md` §3 |
| E-mails não chegam | SMTP padrão limitado | configure SMTP próprio |
| Insights sem Selic | job ainda não rodou | rode o teste manual do §6 |
