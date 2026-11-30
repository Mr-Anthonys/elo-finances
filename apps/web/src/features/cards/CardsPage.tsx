import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import type { CardInvoiceDTO, CardPurchaseDTO, CardSummaryDTO } from '@elo/shared/types';
import { formatDate, monthLabel } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useCardInvoices, useCardPurchases, useCards, useFinancialMutation } from '../../hooks/queries';
import { useToast } from '../../app/toast';
import { PageHeading } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice, PersonTag } from '../../components/ui';
import { WalletTabs } from '../wallet/WalletTabs';
import { AnticipateModal } from './AnticipateModal';
import { CardPurchaseModal, CreditCardModal, InvoiceItemsModal, PayInvoiceModal, STATUS_PILL, shortMonth } from './CardModals';

type ModalState =
  | { type: 'card' } | { type: 'purchase'; cardId?: string } | { type: 'pay'; invoice: CardInvoiceDTO }
  | { type: 'items'; invoice: CardInvoiceDTO } | { type: 'invoices'; card: CardSummaryDTO } | { type: 'reverse'; purchase: CardPurchaseDTO }
  | { type: 'anticipate'; purchase: CardPurchaseDTO };

export function CardsPage() {
  const q = useCards();
  const purchases = useCardPurchases();
  const [modal, setModal] = useState<ModalState | null>(null);
  const items = q.data?.items ?? [];

  return (
    <>
      <PageHeading title="Cuidando do nosso futuro." subtitle="Cartões, faturas e compras parceladas, sem surpresas no vencimento." month={false}
        action={<button type="button" className="button primary" onClick={() => setModal({ type: 'purchase' })} disabled={!items.length}><Icon name="plus" />Nova compra</button>} />
      <WalletTabs />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          {!items.length ? (
            <section className="card section-card section-gap">
              <EmptyState icon="wallet" action={<button type="button" className="button primary" onClick={() => setModal({ type: 'card' })}><Icon name="plus" />Cadastrar cartão</button>}>
                Nenhum cartão ainda. Cadastre com o dia do fechamento e do vencimento — o Elo calcula em qual fatura cada compra cai.
              </EmptyState>
            </section>
          ) : (
            <div className="cards-grid section-gap">
              {items.map((c) => <CardTile key={c.account.id} card={c} onModal={setModal} />)}
              <button type="button" className="card section-card add-card-tile" onClick={() => setModal({ type: 'card' })}>
                <Icon name="plus" />Adicionar outro cartão
              </button>
            </div>
          )}

          {items.length > 0 && (
            <section className="card section-card table-card section-gap">
              <div className="card-head"><div><h2>Compras no cartão</h2><p>Pela data da compra. Cada parcela aparece em Lançamentos no mês da sua fatura.</p></div></div>
              {purchases.isLoading ? <LoadingState /> : !purchases.data?.length ? <EmptyState icon="list">Nenhuma compra registrada.</EmptyState> : (
                <div className="table-wrapper">
                  <table className="full-table">
                    <thead><tr><th>Compra</th><th className="hide-mobile">Cartão</th><th className="hide-mobile">Quem incluiu</th><th>Parcelas</th><th>Total</th><th><span className="screen-reader">Ações</span></th></tr></thead>
                    <tbody>
                      {purchases.data.map((p) => (
                        <tr key={p.id}>
                          <td><div className="transaction-name"><span className="category-icon"><Icon name={p.categoryIcon ?? 'shopping'} /></span><span>{p.description}<small>{formatDate(p.purchaseDate, 'full')} · 1ª fatura {shortMonth(p.firstInvoiceMonth)}</small></span></div></td>
                          <td className="hide-mobile">{p.cardName}</td>
                          <td className="hide-mobile"><PersonTag personId={p.createdByPersonId} /></td>
                          <td>{p.installments === 1 ? 'À vista' : `${p.installments}x`}</td>
                          <td className="amount"><Money value={p.totalAmount} /></td>
                          <td><span className="row-actions">{p.installments > 1 && <button type="button" className="button quiet" style={{ fontSize: 13, minHeight: 34, padding: '8px 11px' }} onClick={() => setModal({ type: 'anticipate', purchase: p })} aria-label={`Antecipar parcelas de ${p.description}`}><Icon name="clock" />Antecipar</button>}<button type="button" className="icon-button" onClick={() => setModal({ type: 'reverse', purchase: p })} aria-label={`Estornar ${p.description}`}><Icon name="undo" /></button></span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          <div className="notice">
            <Icon name="info" />
            <p>Compras no cartão não reduzem o dinheiro disponível na hora: cada parcela conta como despesa no mês da fatura, e o saldo da conta cai quando vocês registram o pagamento da fatura. O patrimônio já desconta o que está comprometido nos cartões. O Elo não se conecta ao banco nem paga faturas automaticamente.</p>
          </div>
        </>
      )}
      {modal?.type === 'card' && <CreditCardModal onClose={() => setModal(null)} />}
      {modal?.type === 'purchase' && <CardPurchaseModal cardId={modal.cardId} onClose={() => setModal(null)} />}
      {modal?.type === 'pay' && <PayInvoiceModal invoice={modal.invoice} onClose={() => setModal(null)} />}
      {modal?.type === 'items' && <InvoiceItemsModal invoice={modal.invoice} onClose={() => setModal(null)} onPay={() => setModal({ type: 'pay', invoice: modal.invoice })} />}
      {modal?.type === 'invoices' && <InvoicesModal card={modal.card} onClose={() => setModal(null)} onOpen={(inv) => setModal({ type: 'items', invoice: inv })} />}
      {modal?.type === 'anticipate' && <AnticipateModal purchase={modal.purchase} onClose={() => setModal(null)} />}
      {modal?.type === 'reverse' && <ReversePurchaseModal purchase={modal.purchase} onClose={() => setModal(null)} />}
    </>
  );
}

function CardTile({ card: c, onModal }: { card: CardSummaryDTO; onModal: (m: ModalState) => void }) {
  const used = c.limitUsedPercent ?? 0;
  const over = c.availableLimit !== null && Number(c.availableLimit) < 0;
  return (
    <section className="card section-card">
      <div className="credit-card">
        <div className="cc-top">
          <div><div className="cc-name">{c.account.name}</div><div className="cc-brand">{[c.account.brand, c.account.institution].filter(Boolean).join(' · ') || 'Cartão de crédito'}</div></div>
          <Icon name="wallet" />
        </div>
        <div>
          <div className="cc-sub">Comprometido no cartão</div>
          <div className="cc-debt"><Money value={c.debt} /></div>
          {c.account.creditLimit && (
            <>
              <div className={`limit-bar ${over ? 'over' : used >= 80 ? 'warn' : ''}`} role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={100} aria-label="Uso do limite"><span style={{ width: `${Math.min(100, used)}%` }} /></div>
              <div className="cc-sub">{over ? 'Acima do limite' : <>Disponível <Money value={c.availableLimit} /></>} de <Money value={c.account.creditLimit} /></div>
            </>
          )}
        </div>
      </div>
      <div className="invoice-box">
        <div>
          <small>Fatura atual (aberta)</small>
          <strong><Money value={c.current?.total ?? '0'} /></strong>
          <span>{c.current ? <>fecha {formatDate(c.current.closing)} · vence {formatDate(c.current.due)}</> : '—'}</span>
        </div>
        <div>
          <small>{c.toPay ? (c.toPay.status === 'vencida' ? 'Vencida — pagar agora' : 'Fechada — a pagar') : 'Próxima fatura'}</small>
          <strong style={c.toPay?.status === 'vencida' ? { color: 'var(--red)' } : undefined}><Money value={c.toPay?.remaining ?? c.next?.total ?? '0'} /></strong>
          <span>{c.toPay ? <>vence {formatDate(c.toPay.due)}</> : c.next ? <>vence {formatDate(c.next.due)}</> : '—'}</span>
        </div>
      </div>
      <p className="best-day" style={{ marginTop: 12 }}><Icon name="calendar" />Fecha todo dia {c.account.closingDay}, vence todo dia {c.account.dueDay}. Melhor dia de compra: {c.account.closingDay}.</p>
      <div className="card-actions">
        <button type="button" className="button quiet" onClick={() => onModal({ type: 'purchase', cardId: c.account.id })}><Icon name="plus" />Compra</button>
        {c.toPay && <button type="button" className="button primary" onClick={() => onModal({ type: 'pay', invoice: c.toPay! })}><Icon name="check" />Pagar fatura</button>}
        <button type="button" className="button secondary" onClick={() => onModal({ type: 'invoices', card: c })}><Icon name="calendar" />Faturas</button>
      </div>
    </section>
  );
}

function InvoicesModal({ card, onClose, onOpen }: { card: CardSummaryDTO; onClose: () => void; onOpen: (i: CardInvoiceDTO) => void }) {
  const q = useCardInvoices(card.account.id);
  const list = (q.data ?? []).filter((i) => i.items > 0 || Number(i.paid) > 0);
  return (
    <Modal title={`Faturas · ${card.account.name}`} description="Passadas e futuras (parcelas já lançadas). Toque numa fatura para ver as compras." onClose={onClose}>
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !list.length ? <EmptyState icon="calendar">Sem faturas com compras ainda.</EmptyState> : (
        <div className="timeline">
          {list.map((i) => {
            const [cls, label] = STATUS_PILL[i.status];
            return (
              <button type="button" key={i.month} onClick={() => onOpen(i)}>
                <span>{monthLabel(i.month)}<small>fecha {formatDate(i.closing)} · vence {formatDate(i.due)} · {i.items} {i.items === 1 ? 'lançamento' : 'lançamentos'}</small></span>
                <span className={`pill ${cls}`}>{label}</span>
                <b><Money value={i.total} /></b>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function ReversePurchaseModal({ purchase, onClose }: { purchase: CardPurchaseDTO; onClose: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, control, handleSubmit, formState: { errors } } = useForm({ defaultValues: { person: '', reason: '' } });
  const m = useFinancialMutation((v: { person: string; reason: string }, key) => api('POST', `/cards/purchases/${purchase.id}/reverse`, { createdByPersonId: v.person, reason: v.reason }, { key }));
  return (
    <Modal title="Estornar esta compra?" description="Todas as parcelas são estornadas (inclusive de faturas futuras). O registro fica no histórico." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 20 }}><Icon name="list" /><p><strong>{purchase.description}</strong><br /><Money value={purchase.totalAmount} /> em {purchase.installments}x · {formatDate(purchase.purchaseDate, 'full')}</p></div>
      <form noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try { await m.mutateAsync(v); toast('Compra estornada. Faturas recalculadas.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível estornar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está estornando.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} label="Quem está estornando?" />} />
          <Field label="Motivo" htmlFor="rp-reason" full error={errors.reason?.message}><input id="rp-reason" maxLength={140} placeholder="Ex.: produto devolvido" {...register('reason', { validate: (v) => v.trim().length > 0 || 'Informe o motivo.' })} /></Field>
        </div>
        <FormFooter onCancel={onClose} label="Estornar compra" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}
