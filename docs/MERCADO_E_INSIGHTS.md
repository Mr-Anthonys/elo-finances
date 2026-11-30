# Mercado e orientações

## Fontes (Banco Central do Brasil — SGS)

| Código interno | Série SGS | Unidade | Periodicidade | Observação |
| --- | --- | --- | --- | --- |
| `selic_meta` | 432 | % a.a. | diária (vigência) | Meta definida pelo Copom. **Publica datas futuras** até a próxima reunião. Não é a Selic efetiva nem retorno de produto. |
| `cdi_anual` | 4389 | % a.a. base 252 | dias úteis | Referência de mercado, não rentabilidade de uma posição. |
| `ipca_mensal` | 433 | % no mês | mensal | IBGE. |
| `ipca_12m` | 13522 | % em 12 meses | mensal | IBGE. |

Conferidas em 26/11/2026 no portal de dados abertos e na API (`api.bcb.gov.br/dados/serie/bcdata.sgs.{id}/dados`).

## Sincronização
- Job diário: Cron Trigger 10:00 UTC (07:00 SP) **ou** `GET /api/internal/jobs/market-refresh` com `Authorization: Bearer CRON_SECRET`. Desligado fora de produção (`MARKET_SYNC_ENABLED`).
- URLs montadas a partir do código da série no banco — nunca de entrada do usuário.
- Busca por **intervalo de datas até hoje** (20 dias para diárias, 120 para mensais). "Últimos N" foi descartado porque a série 432 retornava só datas futuras.
- Timeout de 8 s por chamada, até 3 tentativas com espera crescente; corpo vazio do SGS = falha temporária.
- Grava `market_observations (série, data de referência, valor, consultado em)` com upsert; registra cada execução em `market_sync_runs` (status `success`/`partial`/`failed`, detalhes por série).
- **Idempotência**: no máximo uma execução de cron bem-sucedida por dia (`run_key = cron:AAAA-MM-DD`).
- **Falha**: nada é apagado. A tela mostra o último valor válido, sua data de referência, a data da consulta e o aviso "Última atualização falhou".
- Cache compartilhado: os casais leem a mesma tabela; não há consulta ao BCB por casal ou por renderização.
- "Consultado hoje" ≠ "taxa definida hoje": a tela mostra as duas datas. Uma taxa que não mudou não é tratada como vencida.

## Motor de orientações (`packages/shared/src/insights`)
Determinístico, testado, sem IA. Entrada: meses completos (até 3, com receitas/despesas), saldo disponível, contas dos próximos 30 dias, salários previstos, metas, investimentos, preferências (meses de reserva, tolerância declarada) e indicadores.

| Regra | Dispara quando | Ação sugerida |
| --- | --- | --- |
| Primeiros passos | < 5 movimentos ou nenhum mês completo | cadastrar; **sem diagnóstico** |
| Dívida sem custo | meta de dívida sem taxa | informar CET |
| Dívida cara | taxa anual equivalente > Meta Selic (ou > 20% a.a. sem Selic) | comparar CET × retorno líquido, manter margem |
| Reserva abaixo da meta | alocado < meta (plano ou meses × gasto essencial médio) | priorizar liquidez e baixa oscilação |
| Reserva sem meta | sem plano nem meta em meses | definir a meta |
| Curto prazo (viagem/carro) | prazo ≤ 24 meses | aporte mensal com retorno zero; liquidez antes da data |
| Casa longo prazo | prazo ≥ 36 meses | inflação, vencimento compatível, oscilação antes do vencimento |
| Caixa insuficiente | contas 30 dias > disponível + salários previstos | revisar gastos/datas antes de aportar |
| Concentração | uma posição ≥ 70% da carteira | conferir liquidez/emissor/prazo |
| Gastos essenciais | há meses completos | revisar compromissos |
| Encontro mensal | sempre | rotina de 20 minutos |

Cada orientação traz: `why` (por que apareceu), `dataUsed` (valores com período e referência/consulta do mercado), `actions` e `sources` quando depende de regra externa. Texto educativo: sem promessa de rentabilidade, sem "melhor ativo", sem notícia inventada, sem tratar FGC/tributação como fato fixo. Preferência de risco é um formulário simples, **não** suitability.

IA futura: deve ser opcional, no servidor, com minimização de dados e consentimento; a ausência de chave não pode quebrar nada.
