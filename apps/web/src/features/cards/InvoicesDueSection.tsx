import { useState } from 'react';
import Decimal from 'decimal.js';
import type { CardInvoiceDTO } from '@elo/shared/types';
import { addMonths, formatDate, monthLabel } from '@elo/shared/dates';
import { useInvoicesRange } from '../../hooks/queries';
import { Icon } from '../../components/Icon';
import { Money } from '../../components/ui';
import { InvoiceItemsModal, PayInvoiceModal, STATUS_PILL } from './CardModals';

/** Faturas de cartão do mês (e pendentes anteriores) dentro de "Contas a pagar". */
export function InvoicesDueSection({ month }: { month: string }) {
  const q = useInvoicesRange(addMonths(month, -3), month);
  const [pay, setPay] = useState<CardInvoiceDTO | null>(null);
  const [view, setView] = useState<CardInvoiceDTO | null>(null);
  const list = (q.data ?? []).filter((i) => i.items > 0 && (i.month === month || new Decimal(i.remaining).greaterThan(0)));
  if (!list.length) return null;
  return (
    <section className="card section-card table-card section-gap">
      <div className="card-head"><div><h2>Faturas de cartão</h2><p>Vencem em {monthLabel(month)} ou ainda estão em aberto. O pagamento sai do disponível e não conta como nova despesa.</p></div></div>
      <div className="table-wrapper">
        <table className="full-table">
          <thead><tr><th>Fatura</th><th>Vencimento</th><th>Status</th><th>Falta pagar</th><th>Ações</th></tr></thead>
          <tbody>
            {list.map((i) => {
              const [cls, label] = STATUS_PILL[i.status];
              return (
                <tr key={`${i.cardId}-${i.month}`}>
                  <td><div className="transaction-name"><span className="category-icon"><Icon name="wallet" /></span><span>{i.cardName}<small>Fatura de {monthLabel(i.month)} · total <Money value={i.total} /></small></span></div></td>
                  <td>{formatDate(i.due)}<small style={{ display: 'block', fontSize: 12, color: 'var(--text-3)', marginTop: 5 }}>fecha {formatDate(i.closing)}</small></td>
                  <td><span className={`pill ${cls}`}>{label}</span></td>
                  <td className="amount"><Money value={i.remaining} /></td>
                  <td>
                    <span className="row-actions">
                      {new Decimal(i.remaining).greaterThan(0) && i.status !== 'aberta' && <button type="button" className="button quiet" style={{ fontSize: 13, minHeight: 34, padding: '8px 11px' }} onClick={() => setPay(i)}>Pagar fatura</button>}
                      <button type="button" className="icon-button" onClick={() => setView(i)} aria-label={`Ver compras da fatura ${i.cardName} de ${monthLabel(i.month)}`}><Icon name="list" /></button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pay && <PayInvoiceModal invoice={pay} onClose={() => setPay(null)} />}
      {view && <InvoiceItemsModal invoice={view} onClose={() => setView(null)} onPay={() => { setPay(view); setView(null); }} />}
    </section>
  );
}
