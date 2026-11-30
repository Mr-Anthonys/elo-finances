import { useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import type { CardPurchaseDTO } from '@elo/shared/types';
import { add, parseUserMoney } from '@elo/shared/money';
import { formatDate, monthLabel } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useFinancialMutation, usePurchaseInstallments } from '../../hooks/queries';
import { useToast } from '../../app/toast';
import { Icon } from '../../components/Icon';
import { ErrorState, Field, LoadingState, Modal, Money, PersonChoice, useMoneyText } from '../../components/ui';
import { shortMonth } from './CardModals';

const describe = (n: number[]) => (n.length === 1 ? `a parcela ${n[0]}` : `as parcelas ${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`);

/** Antecipar as últimas N parcelas para a fatura atual (como no app do banco). */
export function AnticipateModal({ purchase, onClose }: { purchase: CardPurchaseDTO; onClose: () => void }) {
  const q = usePurchaseInstallments(purchase.id);
  const toast = useToast();
  const fmt = useMoneyText();
  const [count, setCount] = useState(1);
  const [amount, setAmount] = useState('');
  const [person, setPerson] = useState('');
  const [error, setError] = useState<string | null>(null);

  const eligible = useMemo(
    () => (q.data?.items ?? []).filter((i) => i.anticipable).sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0)),
    [q.data],
  );
  const chosen = eligible.slice(-count);
  const staying = eligible.slice(0, eligible.length - count);
  const sum = add(...chosen.map((i) => i.amount));
  const charged = amount ? parseUserMoney(amount) : sum;
  const discount = charged && new Decimal(sum).greaterThan(charged) ? new Decimal(sum).minus(charged).toFixed(2) : null;
  const cur = q.data?.currentInvoice;

  const m = useFinancialMutation((_: null, key) =>
    api<{ installments: number[]; invoiceMonth: string; due: string }>('POST', `/cards/purchases/${purchase.id}/anticipate`,
      { count, amount: amount ? parseUserMoney(amount) : null, createdByPersonId: person }, { key }));

  return (
    <Modal large title="Antecipar parcelas." description={`${purchase.description} · ${purchase.installments}x no ${purchase.cardName}. As últimas parcelas vão para a fatura atual; as outras seguem normalmente.`} onClose={onClose}>
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !eligible.length ? (
        <div className="notice"><Icon name="info" /><p>Não há parcelas em faturas futuras para antecipar. As restantes já estão na fatura atual ou em faturas fechadas.</p></div>
      ) : (
        <form noValidate onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!person) return setError('Escolha quem está registrando.');
          if (amount && (!charged || new Decimal(charged).greaterThan(sum) || new Decimal(charged).lessThanOrEqualTo(0))) {
            return setError(`O valor cobrado deve ser maior que zero e até ${fmt(sum)}.`);
          }
          try {
            const r = await m.mutateAsync(null);
            toast(`Antecipadas ${describe(r.installments)} para a fatura de ${monthLabel(r.invoiceMonth)} (vence ${formatDate(r.due, 'full')}).`);
            onClose();
          } catch (err) { setError(err instanceof ApiError ? err.message : 'Não foi possível antecipar.'); }
        }}>
          <ul className="history-list" style={{ marginBottom: 16 }}>
            {q.data!.items.map((i) => {
              const willMove = chosen.some((c) => c.id === i.id);
              const [cls, label] = i.status === 'reversed' ? ['muted', 'Antecipada'] : i.installmentNumber === null ? ['info', 'Antecipação'] : willMove ? ['warning', 'Vai antecipar'] : i.anticipable ? ['', 'Futura'] : ['success', 'Fatura atual ou fechada'];
              return (
                <li key={i.id} className={i.status === 'reversed' ? 'reversed-row' : ''}>
                  <span>{i.installmentNumber ? `Parcela ${i.installmentNumber}/${i.installmentCount}` : i.description}<small>fatura de {i.invoiceMonth ? shortMonth(i.invoiceMonth) : '—'}</small></span>
                  <span className="row-actions"><span className={`pill ${cls}`}>{label}</span><b><Money value={i.amount} /></b></span>
                </li>
              );
            })}
          </ul>
          <div className="form-grid">
            <Field label="Quantas parcelas antecipar?" htmlFor="an-count">
              <select id="an-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {eligible.map((_, k) => <option key={k + 1} value={k + 1}>{k + 1} {k === 0 ? 'parcela' : 'parcelas'}</option>)}
              </select>
            </Field>
            <Field label="Valor cobrado (R$)" htmlFor="an-amount" hint={`Soma das parcelas: ${fmt(sum)}. Se o banco deu desconto, informe o valor cobrado.`}>
              <input id="an-amount" inputMode="decimal" placeholder={sum.replace('.', ',')} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            {cur && (
              <p className="plan-preview" style={{ gridColumn: '1/-1', margin: 0 }} aria-live="polite">
                <strong>{describe(chosen.map((c) => c.installmentNumber!))}</strong> ({fmt(charged ?? sum)}) {chosen.length === 1 ? 'vai' : 'vão'} para a <strong>fatura de {monthLabel(cur.month)}</strong>, que fecha em {formatDate(cur.closing, 'full')} e vence em <strong>{formatDate(cur.due, 'full')}</strong>.
                {staying.length > 0 && <> {staying.length === 1 ? 'A parcela' : 'As parcelas'} {staying.map((s) => s.installmentNumber).join(', ')} {staying.length === 1 ? 'segue' : 'seguem'} normalmente.</>}
                {discount && <> Desconto de <strong>{fmt(discount)}</strong>: a dívida e a despesa ficam menores.</>}
              </p>
            )}
            <PersonChoice value={person} onChange={setPerson} label="Quem está registrando?" />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-footer">
            <button type="button" className="button secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="button primary" disabled={m.isPending}><Icon name="clock" />{m.isPending ? 'Antecipando…' : 'Antecipar'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
