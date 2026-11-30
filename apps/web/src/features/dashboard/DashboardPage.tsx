import { useState } from 'react';
import { useNavigate } from 'react-router';
import Decimal from 'decimal.js';
import type { BillOccurrenceDTO, GoalDTO } from '@elo/shared/types';
import { formatDate, monthLabel, monthShort } from '@elo/shared/dates';
import { useDashboard } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { usePrefs } from '../../app/prefs';
import { PageHeading, useView } from '../../components/AppShell';
import { AnimatedWallet } from '../../components/Brand';
import { GOAL_ICON, GOAL_TONE, Icon } from '../../components/Icon';
import { ErrorState, Money } from '../../components/ui';
import { TransactionModal } from '../transactions/TransactionModal';
import { TransactionTable } from '../transactions/TransactionTable';
import { MonthChart } from './MonthChart';

function greeting(): string {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(new Date()));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

const STATUS_LABEL: Record<string, string> = { vencido: 'Em atraso', vence_hoje: 'Vence hoje', a_vencer: 'A vencer', previsto: 'Previsto' };

export function DashboardPage() {
  const { month, person } = useView();
  const { coupleLabel, personName, today } = useHousehold();
  const { hideValues, setHideValues } = usePrefs();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const q = useDashboard(month, person);
  const d = q.data;

  const compare = (cur: string, prev: string) => {
    const p = new Decimal(prev);
    if (p.isZero()) return null;
    const pct = new Decimal(cur).minus(p).dividedBy(p).times(100).toDecimalPlaces(0).toNumber();
    return `${pct > 0 ? '+' : ''}${pct}% vs. mês anterior`;
  };

  return (
    <>
      <PageHeading
        eyebrow={<>{greeting()}, {coupleLabel} <span className="sun"><Icon name="sun" /></span></>}
        title="Juntos, no controle." subtitle="Um olhar para hoje. Mais espaço para os planos de amanhã." people
        action={<button type="button" className="button primary" onClick={() => setAdding(true)}><Icon name="plus" />Novo lançamento</button>}
      />
      {q.isLoading ? (
        <div className="summary-grid"><div className="skeleton skeleton-card" /><div className="skeleton skeleton-card" /><div className="skeleton skeleton-card" /></div>
      ) : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : d && (
        <>
          <div className="summary-grid">
            <section className="card balance-card">
              <div className="balance-label">
                Saldo disponível do casal
                <button type="button" onClick={() => setHideValues(!hideValues)} aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'} aria-pressed={hideValues}><Icon name={hideValues ? 'eyeoff' : 'eye'} /></button>
              </div>
              <div className="balance-amount"><Money value={d.availableNow} big /></div>
              <div className="balance-note">
                Total hoje, {formatDate(d.today, 'full')}{person ? ' · não depende do filtro de pessoa' : ''}
                {d.closingKind === 'closed' && <><br />Fechamento de {monthLabel(month)}: <Money value={d.closingBalance} /></>}
                {d.closingKind === 'future' && <><br />Previsão para o fim de {monthLabel(month)}: <Money value={d.closingBalance} /></>}
              </div>
              <AnimatedWallet />
              <span className="coin-spark" />
              <div className="balance-foot"><Icon name="wallet" /><button type="button" onClick={() => navigate('/carteira')}>Explorar nossa carteira</button></div>
            </section>
            {(['income', 'expense'] as const).map((type) => {
              const income = type === 'income';
              const cmp = d.previous.hasData ? compare(d[type], d.previous[type]) : null;
              return (
                <section key={type} className={`card metric-card ${income ? '' : 'expense'}`}>
                  <div className="metric-head"><span className="metric-icon"><Icon name={income ? 'income' : 'expense'} /></span>{income ? 'Receitas do mês' : 'Despesas do mês'}</div>
                  <div className="metric-value"><Money value={d[type]} big /></div>
                  <div className="metric-bottom">
                    <strong>{income ? d.incomeCount : d.expenseCount} {income ? (d.incomeCount === 1 ? 'entrada' : 'entradas') : (d.expenseCount === 1 ? 'saída' : 'saídas')}</strong>
                    <span>{cmp ?? (person ? `incluídas por ${personName(person)}` : 'confirmadas')}</span>
                  </div>
                  <svg className="mini-spark" viewBox="0 0 90 40" fill="none" aria-hidden="true"><path d={income ? 'M0 34 12 28 24 30 36 17 48 23 60 10 72 13 90 2' : 'M0 25 12 15 24 20 36 10 48 17 60 12 72 22 90 16'} stroke={income ? '#a7cbb8' : '#dbb3ab'} strokeWidth="2" strokeLinecap="round" /></svg>
                </section>
              );
            })}
          </div>

          {!d.hasAnyData && (
            <div className="notice section-gap"><Icon name="info" /><p><strong>Boas-vindas ao espaço de vocês.</strong> Comecem registrando receitas e despesas, cadastrando as contas fixas e os salários. Os números aqui são só de vocês — nada de dados de exemplo.</p></div>
          )}

          <div className="dashboard-grid">
            <MonthChart daily={d.daily} month={month} onAdd={() => setAdding(true)} />
            <section className="card section-card goals-card">
              <div className="card-head"><div><h2>Nossos próximos capítulos</h2><p>Um pouquinho mais perto, a cada dia.</p></div><button type="button" className="text-button" onClick={() => navigate('/planos')}>Ver todos</button></div>
              <div className="goals-list">
                {d.goals.length ? d.goals.map((g) => <GoalRow key={g.id} goal={g} onClick={() => navigate('/planos')} />) : (
                  <div className="empty"><Icon name="target" />Nenhum plano ainda.<br /><button type="button" className="text-button" onClick={() => navigate('/planos')} style={{ marginTop: 12 }}>Criar o primeiro plano</button></div>
                )}
              </div>
            </section>
          </div>

          <div className="dashboard-grid">
            <section className="card section-card table-card">
              <div className="card-head"><div><h2>Últimos movimentos</h2><p>As pequenas decisões do dia a dia.</p></div><button type="button" className="text-button" onClick={() => navigate('/lancamentos')}>Ver todos</button></div>
              <TransactionTable items={d.recent.slice(0, 4)} short onAdd={() => setAdding(true)} />
            </section>
            <section className="card section-card">
              <div className="card-head"><div><h2>Vem por aí</h2><p>Para já deixar tudo combinado.</p></div><button type="button" className="icon-button" onClick={() => navigate('/contas-fixas')} aria-label="Ver todas as contas fixas"><Icon name="calendar" /></button></div>
              {d.upcoming.length || d.upcomingInvoices.length ? (
                <>
                  {d.upcomingInvoices.slice(0, 2).map((i) => (
                    <div className="bill-row" key={`${i.cardId}-${i.month}`}>
                      <div className="bill-date"><b>{i.due.slice(8)}</b><small>{monthShort(i.due)}</small></div>
                      <div className="bill-info"><strong>Fatura {i.cardName}</strong><small>cartão · fatura de {monthLabel(i.month)}</small></div>
                      <div className="bill-amount"><Money value={i.remaining} /><small>{i.status === 'vencida' ? 'Em atraso' : i.status === 'aberta' ? 'Aberta' : 'A pagar'}</small></div>
                    </div>
                  ))}
                  {d.upcoming.slice(0, Math.max(1, 3 - d.upcomingInvoices.length)).map((o) => <BillRow key={o.id} o={o} />)}
                  <div className="bill-total"><span>Total ainda a pagar ({d.upcomingCount + d.upcomingInvoices.length} {d.upcomingCount + d.upcomingInvoices.length === 1 ? 'item' : 'itens'})</span><strong><Money value={d.upcomingTotal} /></strong></div>
                </>
              ) : <div className="empty"><Icon name="check" />Tudo em dia por aqui.<br />Um cuidado a menos para vocês.</div>}
            </section>
          </div>

          <section className="insight-strip">
            <div className="insight-icon"><Icon name="spark" /></div>
            <div><strong>O próximo passo pode ser mais simples do que parece.</strong><p>Juros, reserva e sonhos: orientações calculadas com os números e os planos de vocês.</p></div>
            <button type="button" className="button" onClick={() => navigate('/insights')}>Explorar nossas dicas</button>
          </section>
        </>
      )}
      {adding && <TransactionModal onClose={() => setAdding(false)} defaultDate={month === today.slice(0, 7) ? today : `${month}-01`} />}
    </>
  );
}

export function GoalRow({ goal: g, onClick }: { goal: GoalDTO; onClick: () => void }) {
  const tone = GOAL_TONE[g.kind] ?? '';
  return (
    <button type="button" className="goal-row" onClick={onClick}>
      <span className={`goal-icon ${tone}`}><Icon name={GOAL_ICON[g.kind] ?? 'target'} /></span>
      <span className="goal-body">
        <span className="goal-title">{g.name}<span>{g.percent}%</span></span>
        <span className={`progress ${tone}`}><span style={{ width: `${g.percent}%` }} /></span>
        <span className="goal-meta"><b><Money value={g.allocated} /></b><span>de <Money value={g.targetAmount} /></span></span>
      </span>
    </button>
  );
}

function BillRow({ o }: { o: BillOccurrenceDTO }) {
  const { personName } = useHousehold();
  return (
    <div className="bill-row">
      <div className="bill-date"><b>{o.dueDate.slice(8)}</b><small>{monthShort(o.dueDate)}</small></div>
      <div className="bill-info"><strong>{o.description}</strong><small>{personName(o.responsiblePersonId)} · conta fixa</small></div>
      <div className="bill-amount"><Money value={o.expectedAmount} /><small>{STATUS_LABEL[o.displayStatus] ?? ''}</small></div>
    </div>
  );
}
