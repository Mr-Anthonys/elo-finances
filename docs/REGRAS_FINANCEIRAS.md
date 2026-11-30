# Regras financeiras

## Unidades
- Valores: `numeric(14,2)`; na API, string `"1234.56"`; cálculos com decimal.js (arredondamento comercial, meio para cima).
- Datas financeiras (`date`) ≠ competência (1º dia do mês, exposta como `YYYY-MM`) ≠ auditoria (`timestamptz`).
- "Hoje" = relógio real no fuso do casal (`America/Sao_Paulo`). Nenhuma data do protótipo é usada.

## Efeito de cada operação

| Operação (`kind`) | Disponível | Investimentos | Orçamento |
| --- | --- | --- | --- |
| `opening_balance` | + conta (datado) | + se for conta de investimento | — (não é receita) |
| `income` | + | — | receita |
| `expense` | − (pode ficar negativo, com aviso) | — | despesa |
| `transfer` (mesmo tipo) | move entre contas | move entre posições | — |
| `contribution` (aporte) | − | + | — (não é despesa) |
| `redemption` (resgate) | + | − | — (não é receita) |
| `valuation` (reavaliação) | — | ± delta | — (não é caixa nem salário) |
| Alocação em meta | — | — | — (só destinação) |
| FGTS | — | — | — (informativo) |

O tipo de transferência é **derivado das contas** (disponível→investimento = aporte; investimento→disponível = resgate).

## Saldos
- Saldo de uma conta = soma de `ledger_entries` até a data de corte.
- **Disponível agora** = contas `cash`, lançamentos com data ≤ hoje. É sempre o total do casal — o filtro de pessoa não o altera.
- **Fechamento** de mês passado = saldo até o último dia do mês.
- **Previsão** de mês futuro = saldo + folhas salvas não recebidas − contas fixas pendentes até o fim do mês (rotulado como previsão).
- Patrimônio acompanhado = disponível + investimentos. Metas e FGTS não somam.
- Rendimento ≠ aporte: `netContributed` = saldo − reavaliações; a variação mostrada é só a de reavaliações.

## Bloqueios e concorrência
- Aporte/resgate/transferência travam as contas (`FOR UPDATE`) e exigem que a origem **não fique negativa em nenhuma data** a partir da operação (`account_min_balance_from`).
- Resgate não pode usar dinheiro alocado em metas (liberar antes).
- Despesas reais nunca são bloqueadas por saldo; a resposta traz `negativeBalance`.

## Edição e estorno
- Campos descritivos (descrição, categoria, uso, beneficiário) mudam no próprio evento, com auditoria.
- Valor, data, conta ou competência → **estorno + novo evento** (`details.replaces`).
- Estorno cria evento `reversal` com lançamentos espelhados **na data original**: saldos históricos e totais ficam como se o movimento não tivesse ocorrido, e a evidência permanece.
- Efeitos vinculados no mesmo estorno: ocorrência de conta fixa volta a pendente; folha volta a "a receber"; alocação de meta é desfeita.
- Estorno que deixaria investimento negativo ou meta sem cobertura é bloqueado.

## Contas fixas
- Regra mensal → uma ocorrência por competência (`unique(rule_id, competence)`), gerada sob demanda e idempotente.
- Vencimento no dia escolhido; em meses curtos, último dia (29/30/31, fevereiro bissexto). Não é movido por feriado sem regra explícita.
- Situação calculada com o hoje do casal: previsto (competência futura), a vencer, vence hoje, vencido, pago, cancelado.
- Pagamento: trava a ocorrência → uma despesa com `competence` = mês da conta e `event_date` = data do pagamento (conta de outubro paga em novembro baixa outubro e sai em novembro). Pagamento repetido → 409.
- Editar "esta e as próximas" altera a regra e as ocorrências **pendentes** a partir do mês; pagas nunca mudam. Pausar cancela pendências futuras (motivo `paused`); retomar restaura.

## Salários
- Contrato versionado (um ativo por pessoa). Mudar o contrato não altera folhas salvas.
- Folha por competência = snapshot de proventos, descontos, parâmetros, tabelas usadas e líquido. Salvar **não** gera caixa.
- Data prevista: 5º dia útil do mês seguinte (sábado conta; domingo e feriados aplicáveis não), ou dia fixo contratual. Ajuste manual exige motivo. Competência, previsão e data efetiva são campos separados.
- Recebimento: trava a folha → **uma** receita no mês da data efetiva, com `beneficiary_person_id` = dono do salário e `created_by_person_id` = quem registrou. Recebimento antecipado permitido.
- INSS por competência; IRRF pelo **mês do pagamento** (regime de caixa). Sem tabela vigente → valores do holerite obrigatórios. Modo manual exige origem dos valores (auditoria).
- FGTS (8% geral, 2% aprendiz): informativo; não é desconto, não reduz líquido, não entra no disponível.
- **Adiantamento salarial: não suportado nesta versão** (limitação exibida na tela de Salários). Para não duplicar renda, a orientação é registrar só o recebimento da folha com o valor efetivamente recebido em cada data — não lançar o adiantamento como receita avulsa.

### Tabelas 2026 (conferidas em 26/11/2026)
- INSS (Portaria Interministerial MPS/MF nº 13/2026): 7,5% até 1.621,00; 9% até 2.902,84; 12% até 4.354,27; 14% até 8.475,55 (teto).
- IRRF (Lei 15.191/2025): isento até 2.428,80; 7,5% (−182,16) até 2.826,65; 15% (−394,16) até 3.751,05; 22,5% (−675,49) até 4.664,68; 27,5% (−908,73) acima. Dependente 189,59; desconto simplificado 607,20.
- Redução Lei 15.270/2025: rendimento ≤ 5.000,00 → até 312,89 (limitada ao imposto); 5.000,01–7.350,00 → 978,62 − 0,133145 × rendimento.

## Metas
- Metas são destinações. `goal_allocations` guarda quanto de cada conta está reservado para cada meta.
- "Guardar": **dinheiro novo** (aporte disponível→investimento + alocação, atômicos) ou **já investido** (só aloca valor livre = saldo − alocações, com trava da conta). Liberar devolve a reserva.
- Progresso usa o valor **coberto** (alocação × min(1, saldo/alocado da conta)). Queda de mercado aparece como insuficiência, sem inventar dinheiro.
- Simulação padrão: retorno zero, (meta − coberto) ÷ meses até o prazo — sempre rotulada como simulação.
- Dívidas: saldo, taxa/CET com unidade e prazo, só quando informados.

## Cartões de crédito
- Cartão = conta de **passivo** (`accounts.kind = credit_card`); saldo negativo = dívida (inclui parcelas futuras).
- Fatura identificada pelo **mês do vencimento**. Vencimento = dia de vencimento no mês (ajustado a meses curtos). Fechamento = dia de fechamento no mesmo mês se vier antes do vencimento; senão, no mês anterior.
- Compra entra na fatura cujo fechamento é **depois** da data da compra; comprar no dia do fechamento já vai para a seguinte (melhor dia de compra). Parcela k → fatura (primeira + k − 1). A mesma regra existe em TS e SQL; um teste compara 200 combinações.
- Parcelas em centavos inteiros; a sobra do arredondamento vai na 1ª.
- Cada parcela é uma **despesa no cartão** datada no vencimento da sua fatura → conta no orçamento do mês da fatura; o disponível não muda na compra.
- **Pagamento de fatura** (`card_payment`): sai do disponível e abate a dívida; não é despesa. Pagamento parcial permitido; acima do saldo da fatura → 409.
- Parcela não é estornada sozinha: estorna-se a compra inteira (todas as parcelas, inclusive futuras).
- Patrimônio acompanhado = disponível + investimentos − dívida nos cartões. Compra acima do limite é registrada com aviso.
- Dias de fechamento/vencimento não são editáveis depois do cadastro (definem as faturas já lançadas).

## Excluir contas fixas
- **Só este mês**: a ocorrência some (`cancel_reason = deleted`); os outros meses seguem. Mês já pago não pode ser excluído — estorne o pagamento.
- **Este mês e os próximos**: pendências desse mês em diante somem e a recorrência termina no mês anterior. Se for desde o 1º mês, a regra é excluída (`deleted_at`) e não gera mais ocorrências.
- Ocorrências pagas (e suas despesas) sempre permanecem no histórico.

## Antecipar parcelas do cartão
- O casal escolhe quantas parcelas antecipar; vão as **últimas** que ainda estão em faturas futuras (como no app do banco).
- Elas são estornadas e viram **um** lançamento na **fatura atual** (a que fecha depois de hoje), datado no vencimento dela.
- Valor cobrado = soma das parcelas, ou menor se o banco deu desconto (a dívida e a despesa diminuem pelo desconto). Nunca acima da soma.
- Parcelas da fatura atual ou de faturas fechadas não entram. As demais seguem nas faturas de sempre.
- Estornar a compra depois desfaz também a antecipação.
