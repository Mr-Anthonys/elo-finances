# Status da implementação — Elo

> Atualizado em 26/11/2026. Hospedagem: **Cloudflare** (decisão do usuário; substitui Vercel do prompt).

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
| 9. Deploy e automação | 🟡 preparado, **não publicado** | workflows prontos e com dry-run validado; aguarda acessos externos |

## Bloqueios externos (precisam do usuário)
1. **Repositório GitHub** + environment `production` com secrets/variables (`VARIAVEIS_AMBIENTE.md`).
2. **Projeto Supabase de produção** (ref, chaves, senha do banco, URLs de Auth, SMTP) — `GUIA_SUPABASE.md`.
3. **Conta Cloudflare** (token "Edit Cloudflare Workers", Account ID, subdomínio workers.dev) — `GUIA_CLOUDFLARE_GITHUB.md`.
4. Nenhum commit foi feito ainda (aguardando autorização para commitar/publicar).

**Não há URL de produção ainda.**

## Próximo passo
Com os acessos configurados: commit inicial → push em `main` → acompanhar `Deploy produção` → validar URLs, recuperação de senha e chamadas front→API → teste de RLS em produção (`GUIA_SUPABASE.md` §6) → push de teste para comprovar o fluxo automático.

## Pendências conhecidas (não bloqueiam)
- Adiantamento salarial não suportado (limitação exibida na tela).
- Bundle principal ~800 kB (rotas já são lazy).
- Previews pareados com homologação: configurados no Wrangler, não executados.
- Tabelas INSS/IRRF de 2027 a cadastrar quando oficiais.

## Ambiente local
Supabase do Elo em 553xx (543xx pertence a outro projeto do usuário e não é tocado). `pnpm db:start && pnpm env:local && pnpm dev`.
