import Decimal from 'decimal.js';
import { money, formatBRL, D } from '../money/index.js';
import { formatDate, type ISODate, type YearMonth } from '../dates/index.js';
import type { InsightDTO } from '../types/index.js';

/**
 * Motor de orientações determinístico. Cada regra:
 *  - só dispara com dados suficientes;
 *  - explica por que apareceu (`why`) e quais dados/datas usou (`dataUsed`);
 *  - sugere uma ação prática e cita fonte quando depende de mercado/regra externa.
 * Conteúdo educativo: não promete rentabilidade nem indica "o melhor ativo".
 */

export interface MarketPoint { value: string; referenceDate: ISODate; fetchedAt: string; sourceUrl: string }

export interface InsightContext {
  today: ISODate;
  /** Meses completos mais recentes (até 3), do mais antigo ao mais recente. */
  completeMonths: Array<{ month: YearMonth; income: string; expense: string; essentialExpense: string }>;
  transactionCount: number;
  available: string;
  /** Pendências de contas fixas nos próximos 30 dias. */
  billsNext30: { total: string; count: number };
  /** Salários salvos ainda não recebidos com previsão nos próximos 30 dias. */
  expectedIncomeNext30: string;
  goals: Array<{
    name: string;
    kind: 'emergency' | 'home' | 'car' | 'travel' | 'debt' | 'custom';
    targetAmount: string;
    allocated: string;
    targetDate: ISODate;
    priority: number;
    debtBalance: string | null;
    debtRate: string | null;
    debtRateUnit: 'monthly' | 'yearly' | null;
  }>;
  investments: Array<{ name: string; subtype: string; value: string; liquidity: string | null }>;
  emergencyMonthsTarget: number | null;
  riskTolerance: 'conservative' | 'moderate' | 'bold' | null;
  market: { selic: MarketPoint | null; ipca12m: MarketPoint | null; cdi: MarketPoint | null };
}

const SRC = {
  bcbCopom: { title: 'Banco Central · decisões do Copom', url: 'https://www.bcb.gov.br/controleinflacao/comunicadoscopom' },
  bcbSgs432: { title: 'Banco Central · SGS 432 (Meta Selic)', url: 'https://dadosabertos.bcb.gov.br/dataset/432-taxa-de-juros---meta-selic-definida-pelo-copom' },
  bcbCidadania: { title: 'Banco Central · cidadania financeira', url: 'https://www.bcb.gov.br/cidadaniafinanceira' },
  tesouroSelic: { title: 'Tesouro Direto · Tesouro Selic', url: 'https://www.tesourodireto.com.br/produtos/titulos/selic' },
  tesouroRegras: { title: 'Tesouro Direto · regras e regulamento', url: 'https://www.tesourodireto.com.br/sobre-o-tesouro/regras-e-regulamento' },
  titulosPublicos: { title: 'Portal do Investidor · títulos públicos', url: 'https://www.gov.br/investidor/pt-br/investir/como-investir/tipos-de-investimentos/titulos-publicos' },
};

/** Meses inteiros entre hoje e a data-alvo (mínimo 1). */
export function monthsUntil(today: ISODate, target: ISODate): number {
  const [y1, m1] = today.split('-').map(Number) as [number, number];
  const [y2, m2] = target.split('-').map(Number) as [number, number];
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1));
}

/** Converte taxa mensal em anual equivalente (juros compostos). */
export function annualRate(rate: string, unit: 'monthly' | 'yearly'): Decimal {
  if (unit === 'yearly') return D(rate);
  return D(1).plus(D(rate).dividedBy(100)).pow(12).minus(1).times(100);
}

const pct = (v: Decimal.Value) => `${D(v).toDecimalPlaces(2).toString().replace('.', ',')}%`;

export function buildInsights(ctx: InsightContext): InsightDTO[] {
  const out: InsightDTO[] = [];
  const months = ctx.completeMonths;
  const hasHistory = months.length > 0;
  const avgEssential = hasHistory ? D(months.reduce((a, m) => a.plus(m.essentialExpense), D(0))).dividedBy(months.length) : null;
  const avgExpense = hasHistory ? D(months.reduce((a, m) => a.plus(m.expense), D(0))).dividedBy(months.length) : null;
  const periodLabel = hasHistory ? `${months[0]!.month} a ${months[months.length - 1]!.month}` : '';
  const selic = ctx.market.selic;
  const marketRef = selic
    ? { label: 'Meta Selic', value: `${selic.value.replace('.', ',')}% a.a.`, reference: `referência ${formatDate(selic.referenceDate, 'full')} · consultado em ${formatDate(selic.fetchedAt.slice(0, 10), 'full')}` }
    : null;

  // 6. Dados insuficientes — orientação de cadastro, sem diagnóstico.
  if (ctx.transactionCount < 5 || !hasHistory) {
    out.push({
      id: 'setup',
      tab: 'all',
      icon: 'list',
      tone: '',
      label: 'PRIMEIROS PASSOS',
      title: 'Ainda conhecemos pouco do mês de vocês.',
      body: 'Com mais registros, as orientações passam a usar os números reais do casal. Por enquanto, não fazemos diagnóstico.',
      why: hasHistory
        ? `Há apenas ${ctx.transactionCount} movimentos registrados.`
        : 'Ainda não existe um mês completo com movimentos registrados.',
      dataUsed: [{ label: 'Movimentos registrados', value: String(ctx.transactionCount) }],
      actions: ['Registrem receitas, despesas e contas fixas de pelo menos um mês completo.', 'Cadastrem os objetivos do casal em "Nossos planos".', 'Marquem as categorias essenciais em "Nosso espaço".'],
      sources: [],
      priority: 1,
    });
  }

  // 1. Dívida com custo conhecido.
  for (const g of ctx.goals.filter((x) => x.kind === 'debt')) {
    if (!g.debtRate || !g.debtRateUnit) {
      out.push({
        id: `debt-missing-${g.name}`,
        tab: 'debt',
        icon: 'wallet',
        tone: '',
        label: 'MENOS JUROS, MAIS FÔLEGO',
        title: `Qual é o custo de "${g.name}"?`,
        body: 'Sem a taxa ou o CET do contrato não dá para comparar a dívida com outras escolhas. Informem esse dado no plano.',
        why: 'Existe um plano de quitação de dívida sem taxa informada.',
        dataUsed: [{ label: 'Plano', value: g.name }],
        actions: ['Consultem o CET no contrato ou no app do banco.', 'Registrem a taxa e a unidade (ao mês ou ao ano) no plano.'],
        sources: [SRC.bcbCidadania],
        priority: 2,
      });
      continue;
    }
    const annual = annualRate(g.debtRate, g.debtRateUnit);
    const high = selic ? annual.greaterThan(D(selic.value)) : annual.greaterThan(20);
    if (!high) continue;
    out.push({
      id: `debt-${g.name}`,
      tab: 'debt',
      icon: 'wallet',
      tone: '',
      label: 'MENOS JUROS, MAIS FÔLEGO',
      title: 'Uma dívida cara merece prioridade.',
      body: `O custo informado de "${g.name}" equivale a cerca de ${pct(annual)} ao ano. Comparem esse custo com o retorno líquido e o risco de investir antes de aumentar aportes, mantendo uma margem para imprevistos.`,
      why: selic ? 'O custo anual informado da dívida supera a Meta Selic vigente, uma referência de juros básicos.' : 'O custo anual informado é elevado.',
      dataUsed: [
        { label: 'Taxa informada', value: `${g.debtRate.replace('.', ',')}% ${g.debtRateUnit === 'monthly' ? 'a.m.' : 'a.a.'}` },
        { label: 'Equivalente anual', value: pct(annual) },
        ...(g.debtBalance ? [{ label: 'Saldo devedor informado', value: formatBRL(g.debtBalance) }] : []),
        ...(marketRef ? [marketRef] : []),
      ],
      actions: ['Peçam proposta de antecipação ou renegociação com o CET por escrito.', 'Mantenham uma parte da reserva antes de usar tudo na quitação.', 'Depois de quitar, direcionem a antiga parcela para a reserva ou um plano.'],
      sources: selic ? [SRC.bcbCidadania, SRC.bcbSgs432] : [SRC.bcbCidadania],
      priority: 1,
    });
  }

  // 2. Reserva abaixo da meta.
  const reserveGoal = ctx.goals.find((g) => g.kind === 'emergency');
  const reserveTarget = reserveGoal
    ? D(reserveGoal.targetAmount)
    : ctx.emergencyMonthsTarget && avgEssential && avgEssential.greaterThan(0)
      ? avgEssential.times(ctx.emergencyMonthsTarget)
      : null;
  if (reserveTarget && reserveTarget.greaterThan(0)) {
    const have = reserveGoal ? D(reserveGoal.allocated) : D(0);
    if (have.lessThan(reserveTarget)) {
      const ratio = have.dividedBy(reserveTarget).times(100).toDecimalPlaces(0).toNumber();
      out.push({
        id: 'reserve',
        tab: 'reserve',
        icon: 'shield',
        tone: '',
        label: 'COMECE PELA TRANQUILIDADE',
        title: 'A reserva vem antes do próximo risco.',
        body: `A reserva está em ${ratio}% da meta. Para esse dinheiro, liquidez e baixa oscilação costumam pesar mais do que buscar o maior retorno.`,
        why: 'O valor alocado na reserva de emergência está abaixo da meta definida pelo casal.',
        dataUsed: [
          { label: 'Alocado na reserva', value: formatBRL(money(have)) },
          { label: 'Meta da reserva', value: formatBRL(money(reserveTarget)), reference: reserveGoal ? `plano "${reserveGoal.name}"` : `${ctx.emergencyMonthsTarget} meses de gastos essenciais (${periodLabel})` },
          ...(avgEssential ? [{ label: 'Gasto essencial médio', value: formatBRL(money(avgEssential)), reference: periodLabel }] : []),
          ...(marketRef ? [marketRef] : []),
        ],
        actions: ['Comparem opções pós-fixadas com liquidez diária, conferindo prazo de resgate, emissor, custos e tributação.', 'Mantenham uma parte com acesso imediato para emergências fora do horário de negociação.', 'A Selic não é o retorno líquido de um produto: comparem após impostos e taxas.'],
        sources: [SRC.tesouroSelic, ...(selic ? [SRC.bcbSgs432] : [])],
        priority: 2,
      });
    }
  } else if (!reserveGoal) {
    out.push({
      id: 'reserve-missing',
      tab: 'reserve',
      icon: 'shield',
      tone: '',
      label: 'COMECE PELA TRANQUILIDADE',
      title: 'Quanto seria uma reserva confortável para vocês?',
      body: 'Ainda não há meta de reserva de emergência. Definam quantos meses de gastos essenciais querem cobrir.',
      why: 'Nenhum plano de reserva de emergência nem meta em meses foi cadastrado.',
      dataUsed: avgEssential ? [{ label: 'Gasto essencial médio', value: formatBRL(money(avgEssential)), reference: periodLabel }] : [],
      actions: ['Criem um plano do tipo "Reserva de emergência".', 'Ou informem a meta em meses em "Nosso espaço".'],
      sources: [],
      priority: 3,
    });
  }

  // 3. Objetivos de curto prazo (viagem/carro).
  for (const g of ctx.goals.filter((x) => x.kind === 'travel' || x.kind === 'car')) {
    const m = monthsUntil(ctx.today, g.targetDate);
    if (m > 24) continue;
    const remaining = Decimal.max(0, D(g.targetAmount).minus(g.allocated));
    const monthly = remaining.dividedBy(m);
    out.push({
      id: `short-${g.name}`,
      tab: g.kind === 'travel' ? 'travel' : 'car',
      icon: g.kind === 'travel' ? 'plane' : 'car',
      tone: g.kind === 'travel' ? 'green' : 'peach',
      label: g.kind === 'travel' ? 'PARA OS PLANOS MAIS PRÓXIMOS' : 'PARA O PRÓXIMO CARRO',
      title: g.kind === 'travel' ? 'A viagem tem data. O dinheiro também.' : 'O preço do carro é só o começo.',
      body: `Faltam ${formatBRL(money(remaining))} em ${m} ${m === 1 ? 'mês' : 'meses'} — cerca de ${formatBRL(money(monthly))} por mês, sem contar rendimento. Para prazos curtos, previsibilidade e liquidez antes da data costumam importar mais que o maior retorno.`,
      why: `O plano "${g.name}" vence em até 24 meses.`,
      dataUsed: [
        { label: 'Meta', value: formatBRL(g.targetAmount) },
        { label: 'Alocado', value: formatBRL(g.allocated) },
        { label: 'Prazo', value: formatDate(g.targetDate, 'full') },
        { label: 'Hipótese', value: 'retorno zero (simulação conservadora)' },
      ],
      actions: g.kind === 'travel'
        ? ['Escolham aplicações cujo resgate esteja disponível antes dos pagamentos.', 'Para viagem internacional, incluam margem para câmbio e IOF.', 'Evitem títulos longos que talvez precisem ser vendidos antes do vencimento.']
        : ['Incluam seguro, IPVA, manutenção e combustível na meta.', 'Ao financiar, comparem o CET e a soma de todas as parcelas.', 'Confiram se o gasto mensal continua cabendo após a compra.'],
      sources: [SRC.tesouroRegras],
      priority: 3,
    });
  }

  // 4. Casa no longo prazo.
  for (const g of ctx.goals.filter((x) => x.kind === 'home')) {
    const m = monthsUntil(ctx.today, g.targetDate);
    if (m < 36) continue;
    const ipca = ctx.market.ipca12m;
    out.push({
      id: `home-${g.name}`,
      tab: 'home',
      icon: 'home',
      tone: 'peach',
      label: 'UM SONHO DE LONGO PRAZO',
      title: 'Mais horizonte para o primeiro lar.',
      body: 'Em prazos longos, a inflação corrói o poder de compra. Títulos atrelados à inflação podem ser estudados, mas oscilam antes do vencimento: o vencimento deve conversar com a data da compra. Não é uma recomendação universal.',
      why: `O plano "${g.name}" tem prazo de ${m} meses.`,
      dataUsed: [
        { label: 'Prazo', value: formatDate(g.targetDate, 'full') },
        ...(ipca ? [{ label: 'IPCA 12 meses', value: `${ipca.value.replace('.', ',')}%`, reference: `referência ${formatDate(ipca.referenceDate, 'full')}` }] : []),
      ],
      actions: ['Escolham vencimento compatível com a data do objetivo.', 'Vender antes do vencimento pode gerar resultado diferente do contratado, inclusive perda.', 'Separem a entrada da casa da reserva para documentação e mudança.'],
      sources: [SRC.titulosPublicos, SRC.tesouroRegras],
      priority: 4,
    });
  }

  // 5. Compromissos acima do caixa.
  const cash = D(ctx.available).plus(ctx.expectedIncomeNext30);
  if (D(ctx.billsNext30.total).greaterThan(cash)) {
    out.push({
      id: 'cashflow',
      tab: 'budget',
      icon: 'calendar',
      tone: 'peach',
      label: 'ATENÇÃO AO CAIXA',
      title: 'Os próximos vencimentos superam o dinheiro disponível.',
      body: 'Antes de novos aportes, revisem gastos e datas de pagamento dos próximos 30 dias.',
      why: 'As contas fixas pendentes nos próximos 30 dias somam mais do que o saldo disponível mais as receitas previstas.',
      dataUsed: [
        { label: 'Contas pendentes (30 dias)', value: `${formatBRL(ctx.billsNext30.total)} · ${ctx.billsNext30.count} contas` },
        { label: 'Saldo disponível hoje', value: formatBRL(ctx.available) },
        { label: 'Salários previstos (30 dias)', value: formatBRL(ctx.expectedIncomeNext30) },
      ],
      actions: ['Priorizem contas com multa ou juros mais altos.', 'Negociem datas de vencimento próximas ao recebimento.', 'Adiem aportes até o caixa ficar positivo.'],
      sources: [],
      priority: 1,
    });
  }

  // 7. Concentração e liquidez da carteira.
  const total = ctx.investments.reduce((a, i) => a.plus(i.value), D(0));
  if (total.greaterThan(0) && ctx.investments.length >= 1) {
    const top = [...ctx.investments].sort((a, b) => D(b.value).comparedTo(a.value))[0]!;
    const share = D(top.value).dividedBy(total).times(100);
    if (share.greaterThanOrEqualTo(70) && ctx.investments.length > 1) {
      out.push({
        id: 'concentration',
        tab: 'reserve',
        icon: 'chart',
        tone: 'green',
        label: 'UMA VISÃO DO TODO',
        title: 'Boa parte da carteira está em um só lugar.',
        body: `"${top.name}" representa ${share.toDecimalPlaces(0).toString()}% do valor acompanhado. Concentração não é necessariamente um problema, mas vale conferir liquidez, emissor e prazo em relação aos objetivos.`,
        why: 'Uma única posição concentra 70% ou mais do valor investido.',
        dataUsed: [{ label: top.name, value: `${formatBRL(top.value)} de ${formatBRL(money(total))}` }],
        actions: ['Confiram se os prazos de resgate atendem às datas dos planos.', 'Verifiquem regras de garantia aplicáveis ao emissor antes de concentrar mais.'],
        sources: [SRC.titulosPublicos],
        priority: 5,
      });
    }
  }

  // Orçamento: participação dos essenciais (só com histórico).
  if (hasHistory && avgExpense && avgExpense.greaterThan(0) && avgEssential) {
    const share = avgEssential.dividedBy(avgExpense).times(100).toDecimalPlaces(0).toNumber();
    out.push({
      id: 'essential-share',
      tab: 'budget',
      icon: 'target',
      tone: '',
      label: 'UM SINAL DO ORÇAMENTO',
      title: `${share}% das despesas estão em gastos essenciais.`,
      body: 'Esses compromissos definem quanto sobra para os planos. Revisem-nos antes de definir novos aportes.',
      why: `Média dos meses completos ${periodLabel}, usando as categorias marcadas como essenciais.`,
      dataUsed: [
        { label: 'Despesa média mensal', value: formatBRL(money(avgExpense)), reference: periodLabel },
        { label: 'Essenciais (média)', value: formatBRL(money(avgEssential)), reference: periodLabel },
      ],
      actions: ['Reservem 20 minutos por mês para revisar contas fixas e limites.', 'Escolham qual plano recebe o próximo aporte.'],
      sources: [],
      priority: 5,
    });
  }

  // Conversa mensal: sempre presente, educativa.
  out.push({
    id: 'routine',
    tab: 'all',
    icon: 'people',
    tone: 'green',
    label: 'UM COMBINADO QUE FUNCIONA',
    title: 'Um encontro mensal para o dinheiro.',
    body: 'Reservem 20 minutos para olhar gastos fixos, combinar limites e escolher qual plano recebe o próximo aporte.',
    why: 'Sugestão de rotina, independente dos números.',
    dataUsed: [],
    actions: ['Confiram salários líquidos e vencimentos do mês.', 'Separem despesas essenciais, gastos pessoais e dinheiro para objetivos.', 'Escolham uma divisão que faça sentido: igual, proporcional à renda ou outro acordo.'],
    sources: [],
    priority: 9,
  });

  return out.sort((a, b) => a.priority - b.priority);
}
