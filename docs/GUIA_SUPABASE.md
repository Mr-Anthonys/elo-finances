# Guia Supabase (produção e homologação)

> Confira os requisitos do plano contratado (limites de e-mail, backups, branches). Nada aqui presume gratuidade.

## 1. Criar o projeto
1. supabase.com → **New project**. Nome: `elo-producao` (e, se quiser homologação, outro projeto `elo-homologacao`).
2. Região: **South America (São Paulo)**. Defina uma senha forte para o banco e guarde-a no gerenciador de senhas → vira o secret `SUPABASE_PRODUCTION_DB_PASSWORD`.
3. Após criar: **Project Settings → General → Project ID** = `SUPABASE_PRODUCTION_PROJECT_REF`. A URL é `https://<ref>.supabase.co` = `SUPABASE_PRODUCTION_URL`.

## 2. Chaves
**Project Settings → API Keys**:
- **Publishable key** (`sb_publishable_…`) → variável pública `SUPABASE_PRODUCTION_PUBLISHABLE_KEY`.
- **Secret key** (`sb_secret_…`) → secret `SUPABASE_PRODUCTION_SECRET_KEY`. Usada **só** pelo job de mercado.
- Recomendado: em **JWT Keys**, migrar para chaves de assinatura assimétricas — o `getClaims` passa a verificar o token localmente via JWKS.

## 3. Auth
**Authentication → URL Configuration**:
- **Site URL**: `PROD_WEB_URL` (ex.: `https://elo-web.<subdominio>.workers.dev`).
- **Redirect URLs** (exatas, sem curinga): `PROD_WEB_URL/auth/callback` e `PROD_WEB_URL/redefinir-senha`.

**Authentication → Sign In / Providers → Email**: Email habilitado, **Confirm email = ligado**.
**Authentication → Policies/Passwords**: mínimo 8 caracteres, exigir letras e dígitos (o local usa o mesmo em `config.jsonc`).

**SMTP**: o envio padrão do Supabase tem limite baixo de e-mails por hora e serve só para testes. Para produção, configure **Authentication → Emails → SMTP Settings** com um provedor (domínio verificado, SPF/DKIM). Sem isso, confirmações e recuperações podem não chegar.

Opcional: personalize os modelos de e-mail (Confirm signup, Reset password) em português.

## 4. Aplicar as migrações
Normalmente o workflow faz isso. Para conferir manualmente (PowerShell ou bash):

```bash
pnpm exec supabase login                       # abre o navegador; token fica no seu computador
pnpm exec supabase link --project-ref <REF>    # confirme que o REF é o de PRODUÇÃO
pnpm exec supabase db push --remote=<REF> --dry-run   # mostra o que será aplicado
pnpm exec supabase db push --remote=<REF>
```

⚠️ Na CLI v3, `db push` sem `--remote` age no banco **local**. Nunca rode `db reset` contra produção.

## 5. Conferir que está no projeto certo
- **Table Editor**: devem existir `households`, `financial_events`, `ledger_entries`, `bill_occurrences`, `payrolls`, `goals`, `market_series` (com 4 linhas).
- **Database → Migrations**: as 8 migrações listadas em `BANCO_E_RLS.md`.
- **Authentication → Policies**: todas as tabelas com RLS **Enabled**.
- Produção começa **vazia**: não rode `pnpm seed:demo` em produção (o script recusa URLs remotas sem `ALLOW_REMOTE_DEMO_SEED=staging`).

## 6. Validar o RLS em produção (uma vez, após o primeiro deploy)
1. Crie duas contas de teste pelo app (`teste-a@…`, `teste-b@…`), conclua o onboarding de ambas.
2. Na conta A, registre uma despesa. Na conta B, abra `PROD_API_URL/api/v1/transactions` com o token de B (DevTools → Application → Local Storage → `sb-…-auth-token` → `access_token`): a despesa de A **não** aparece.
3. Remova as contas de teste: **Authentication → Users → … → Delete user** (o casal é removido em cascata).

## 7. Homologação
Projeto separado (`elo-homologacao`) com as mesmas etapas; URLs de redirecionamento apontando para o frontend de staging. Pode receber `ALLOW_REMOTE_DEMO_SEED=staging pnpm seed:demo` usando um `.dev.vars` de homologação.

## 8. Backups
Verifique no plano contratado a política de backup/PITR (**Database → Backups**). Antes de migrações destrutivas, faça um backup lógico: `pnpm exec supabase db dump --remote=<REF> -f backup.sql` (não versionar o arquivo).
