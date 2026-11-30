# Status da implementação — Elo

> Atualizado em 30/11/2026. Hospedagem: **Cloudflare** (decisão do usuário; substitui Vercel do prompt).

## Etapas

| Etapa | Situação | Evidência |
| --- | --- | --- |
| 1. Inspeção e preparação | ✅ | monorepo pnpm 12, versões fixadas, scripts portáveis (Node, funcionam em PowerShell e bash) |
| 2. Banco, RLS e autenticação | ✅ | 8 migrações (vazio + incremental), pgTAP 6/6, RLS com dois casais |
| 3. Layout React fiel | ✅ | CSS do protótipo intocado; capturas 1440 e 390 conferidas; responsivo 1440/1280/768/390/360 |
| 4. Financeiro principal | ✅ | contas, saldo inicial datado, lançamentos, estorno/edição, filtros, paginação, CSV, aportes/resgates, dashboard |
| 5. Contas fixas e salários | ✅ | ocorrências idempotentes, pagamento atômico, folha snapshot, INSS/IRRF 2026, 5º dia útil |
| 6. Carteira e metas | ✅ | reavaliação com histórico, alocações sem dupla contagem, simulação transparente |
| 7. Mercado e insights | ✅ | BCB/SGS real, job autenticado e idempotente, motor de regras explicável |
| 8. Validação e documentação | ✅ | `docs/TESTES_E_VALIDACAO.md` (todos os testes verdes); documentação completa |
| 9. Deploy e automação | ✅ publicado | run 46443582553 verde (CI → migrações → API → web → smoke); SHA 90f4939 |

## Produção
- Frontend: https://elo-web.andreasanthony92.workers.dev
- API: https://elo-api.andreasanthony92.workers.dev (`/health` → env production)
- Supabase: projeto `elo-finances` (9 migrações após o deploy dos cartões)
- Deploy: push em `main` → `.github/workflows/deploy-production.yml` (um único caminho; URLs derivadas do subdomínio workers.dev)

## Ações pendentes do usuário
1. Supabase → Authentication → URL Configuration: Site URL = frontend; Redirect URLs = `<frontend>/auth/callback` e `<frontend>/redefinir-senha`.
2. SMTP próprio no Supabase (o envio padrão tem limite baixo).
3. Validar RLS em produção com duas contas de teste (GUIA_SUPABASE §6).
4. Indicadores de mercado: primeira sincronização no cron de 10:00 UTC (07:00 SP) ou manualmente com o CRON_SECRET (GUIA_CLOUDFLARE_GITHUB §6).

## Lições do primeiro deploy
- `supabase db push` no CI exige `--yes`.
- `wrangler secret bulk` publica nova versão: smoke checks precisam aguardar a propagação.

## Próximas funcionalidades (backlog)
1. **Importar extrato bancário (OFX/CSV)** — upload em Lançamentos, prévia antes de gravar, conta/cartão de destino, quem incluiu, categorias sugeridas, deduplicação pelo identificador da transação (FITID) e conciliação com lançamentos existentes (ex.: conta fixa já paga). Sem custo e sem senha do banco. Testar com os formatos dos bancos usados pelo casal.
2. **Conexão automática via Open Finance** (depois do item 1) — exige contratar um agregador credenciado (ex.: Pluggy, Belvo), consentimento explícito dos dois (LGPD), chave só no servidor, avaliação de custo. Nunca pedir/guardar senha do banco.

## Pendências conhecidas (não bloqueiam)
- Adiantamento salarial não suportado (limitação exibida na tela).
- Bundle principal ~800 kB (rotas já são lazy).
- Previews pareados com homologação: configurados no Wrangler, não executados.
- Tabelas INSS/IRRF de 2027 a cadastrar quando oficiais.

## Ambiente local
Supabase do Elo em 553xx (543xx pertence a outro projeto do usuário e não é tocado). `pnpm db:start && pnpm env:local && pnpm dev`.
