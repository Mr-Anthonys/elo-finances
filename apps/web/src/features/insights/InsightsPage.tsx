import { useState } from 'react';
import type { InsightDTO, MarketIndicatorDTO } from '@elo/shared/types';
import { formatDate } from '@elo/shared/dates';
import { useInsights } from '../../hooks/queries';
import { PageHeading } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { ErrorState, LoadingState, Modal } from '../../components/ui';

const TABS = [['all', 'Para vocês'], ['reserve', 'Reserva & rotina'], ['budget', 'Orçamento'], ['travel', 'Viagem'], ['home', 'Casa'], ['car', 'Carro'], ['debt', 'Quitar dívidas']] as const;
const pct = (v: string) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function InsightsPage() {
  const q = useInsights();
  const [tab, setTab] = useState<string>('all');
  const [open, setOpen] = useState<InsightDTO | null>(null);
  const selic = q.data?.market.find((m) => m.code === 'selic_meta');
  const list = q.data?.insights.filter((i) => tab === 'all' || i.tab === tab || (tab === 'reserve' && i.tab === 'all' && i.id === 'routine')) ?? [];

  return (
    <>
      <PageHeading title="Boas escolhas, juntos." subtitle="O cenário financeiro encontra os objetivos de vocês." month={false} />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data && (
        <>
          <section className="insight-hero">
            <div>
              <div className="eyebrow"><Icon name="spark" />UM OLHAR PARA O CENÁRIO</div>
              <h2>O mercado muda.<br />O plano de vocês continua no centro.</h2>
              <p>Indicadores oficiais do Banco Central, atualizados uma vez por dia. Servem de referência para comparar alternativas — não são a rentabilidade de nenhum produto específico.</p>
            </div>
            <MarketChip m={selic} />
          </section>

          <div className="insight-tabs" role="tablist" aria-label="Filtrar orientações por objetivo">
            {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
          </div>

          <div className="three-grid section-gap">
            {list.map((a) => (
              <article className="card advice-card" key={a.id}>
                <div className={`goal-icon ${a.tone}`}><Icon name={a.icon} /></div>
                <div className="eyebrow">{a.label}</div>
                <h2>{a.title}</h2>
                <p>{a.body}</p>
                <button type="button" className="text-button" onClick={() => setOpen(a)}>Por que estou vendo isso?</button>
              </article>
            ))}
            {!list.length && <div className="card section-card"><div className="empty"><Icon name="spark" />Nenhuma orientação para este filtro com os dados atuais.</div></div>}
          </div>

          <section className="card section-card section-gap">
            <div className="card-head"><div><h2>Indicadores de referência</h2><p>Fonte: Banco Central do Brasil · SGS. Datas de referência e de consulta separadas.</p></div></div>
            <div className="table-wrapper">
              <table className="compact-table">
                <thead><tr><th>Indicador</th><th>Valor</th><th className="hide-mobile">Referência</th><th className="hide-mobile">Consultado em</th><th>Fonte</th></tr></thead>
                <tbody>
                  {q.data.market.map((m) => (
                    <tr key={m.code}>
                      <td>{m.name}</td>
                      <td>{m.value ? `${pct(m.value)} ${m.unit}` : 'sem dado'}</td>
                      <td className="hide-mobile">{m.referenceDate ? formatDate(m.referenceDate, 'full') : '—'}</td>
                      <td className="hide-mobile">{m.fetchedAt ? formatDate(m.fetchedAt.slice(0, 10), 'full') : '—'}</td>
                      <td><a className="text-button" href={m.sourceUrl} target="_blank" rel="noopener noreferrer">BCB</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="notice">
            <Icon name="info" />
            <p>{q.data.context.note} Meses completos usados: {q.data.context.monthsUsed.length ? q.data.context.monthsUsed.join(', ') : 'nenhum ainda'}. Antes de decidir, confiram taxas atuais, liquidez, tributação, riscos, garantias aplicáveis e o perfil de investidor junto à instituição.</p>
          </div>
        </>
      )}
      {open && (
        <Modal large title={open.title} description="Uma orientação para conversar e decidir a dois." onClose={() => setOpen(null)}>
          <div className="article-body">
            <p>{open.body}</p>
            <h3>Por que apareceu</h3>
            <p className="why">{open.why}</p>
            {open.dataUsed.length > 0 && (
              <>
                <h3>Dados usados</h3>
                <ul className="data-used">{open.dataUsed.map((d) => <li key={d.label}><span>{d.label}{d.reference && <small>{d.reference}</small>}</span><b>{d.value}</b></li>)}</ul>
              </>
            )}
            {open.actions.length > 0 && <><h3>Um próximo passo</h3><ul>{open.actions.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {open.sources.length > 0 && <><h3>Para conferir na fonte</h3><ul>{open.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul></>}
            <div className="notice"><Icon name="info" /><p>Conteúdo educativo, sem promessa de rentabilidade nem indicação de produto. A adequação depende de prazo, risco, liquidez e da situação de vocês.</p></div>
          </div>
        </Modal>
      )}
    </>
  );
}

function MarketChip({ m }: { m: MarketIndicatorDTO | undefined }) {
  if (!m?.value || !m.referenceDate) {
    return <div className="market-chip"><small>Meta Selic</small><strong style={{ fontSize: 18 }}>sem dado</strong><p>A primeira sincronização<br />ainda não aconteceu.</p></div>;
  }
  const failed = m.lastSync && m.lastSync.status !== 'success';
  return (
    <div className="market-chip">
      <small>Meta Selic</small>
      <strong>{pct(m.value)}<span style={{ fontSize: 12, fontWeight: 400 }}> % a.a.</span></strong>
      <p>Vigente em {formatDate(m.referenceDate, 'full')}<br />Consultado em {formatDate(m.fetchedAt!.slice(0, 10), 'full')}{failed && <><br /><b>Última atualização falhou</b></>}</p>
    </div>
  );
}
