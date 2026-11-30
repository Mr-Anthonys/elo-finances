import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import type { TransactionDTO } from '@elo/shared/types';
import { formatDate } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useFinancialMutation } from '../../hooks/queries';
import { useToast } from '../../app/toast';
import { Icon } from '../../components/Icon';
import { EmptyState, Field, FormFooter, Modal, Money, PersonChoice, PersonTag } from '../../components/ui';
import { TransactionModal } from './TransactionModal';

export const KIND_LABEL: Record<string, string> = {
  income: 'Receita', expense: 'Despesa', transfer: 'Transferência', contribution: 'Aporte', redemption: 'Resgate',
  valuation: 'Reavaliação', opening_balance: 'Saldo inicial', reversal: 'Estorno', card_payment: 'Pagamento de fatura',
};
const SIGN: Record<string, '+' | '−' | '↔'> = { card_payment: '↔', income: '+', expense: '−', contribution: '↔', redemption: '↔', transfer: '↔', opening_balance: '+', valuation: '↔' };

export function TransactionTable({ items, short = false, onAdd }: { items: TransactionDTO[]; short?: boolean; onAdd?: () => void }) {
  const [editing, setEditing] = useState<TransactionDTO | null>(null);
  const [reversing, setReversing] = useState<TransactionDTO | null>(null);
  if (!items.length) {
    return <EmptyState action={onAdd && <button type="button" className="text-button" onClick={onAdd}>Adicionar o primeiro</button>}>Nenhum lançamento por aqui ainda.</EmptyState>;
  }
  return (
    <>
      <div className="table-wrapper">
        <table className={short ? '' : 'full-table'}>
          <thead>
            <tr>
              <th>Descrição</th>
              {!short && <th>Categoria</th>}
              <th className="hide-mobile">Quem incluiu</th>
              <th className="hide-mobile">Data</th>
              <th>Valor</th>
              {!short && <th><span className="screen-reader">Ações</span></th>}
            </tr>
          </thead>
          <tbody>
            {items.map((t) => {
              const reversed = t.status === 'reversed';
              const isInstallment = !!t.cardPurchaseId;
              const editable = !reversed && !isInstallment && ['income', 'expense', 'transfer', 'contribution', 'redemption'].includes(t.kind);
              return (
                <tr key={t.id} className={reversed ? 'reversed-row' : ''}>
                  <td>
                    <div className="transaction-name">
                      <span className={`category-icon ${t.kind === 'income' ? 'green' : t.categoryIcon === 'food' ? 'peach' : ''}`}>
                        <Icon name={t.categoryIcon ?? (t.kind === 'income' ? 'income' : t.kind === 'expense' ? 'coin' : 'transfer')} />
                      </span>
                      <span>
                        {t.description}
                        <small>
                          {isInstallment ? `Cartão ${t.accountName} · ${t.installmentCount && t.installmentCount > 1 ? `parcela ${t.installmentNumber}/${t.installmentCount}` : 'à vista'}` : short ? (t.categoryName ?? KIND_LABEL[t.kind]) : `${KIND_LABEL[t.kind]} · ${t.scope === 'personal' ? 'Pessoal' : 'Compartilhado'}`}
                          {t.counterAccountName && !isInstallment ? ` · ${t.accountName} → ${t.counterAccountName}` : ''}
                          {t.competence && t.competence !== t.date.slice(0, 7) ? ` · competência ${t.competence.slice(5)}/${t.competence.slice(0, 4)}` : ''}
                          {reversed ? ` · estornado${t.reversalReason ? `: ${t.reversalReason}` : ''}` : ''}
                        </small>
                      </span>
                    </div>
                  </td>
                  {!short && <td><span className={`pill ${reversed ? 'muted' : ''}`}>{t.categoryName ?? KIND_LABEL[t.kind]}</span></td>}
                  <td className="hide-mobile"><PersonTag personId={t.createdByPersonId} /></td>
                  <td className="hide-mobile">{formatDate(t.date)}</td>
                  <td className={`amount ${t.kind === 'income' ? 'positive' : ['contribution', 'redemption', 'transfer'].includes(t.kind) ? 'investment' : ''} ${reversed ? 'reversed' : ''}`}>
                    <Money value={t.amount} sign={SIGN[t.kind]} />
                  </td>
                  {!short && (
                    <td>
                      <span className="row-actions">
                        {editable && <button type="button" className="icon-button" onClick={() => setEditing(t)} aria-label={`Editar ${t.description}`}><Icon name="edit" /></button>}
                        {!reversed && !isInstallment && t.kind !== 'reversal' && <button type="button" className="icon-button" onClick={() => setReversing(t)} aria-label={`Estornar ${t.description}`}><Icon name="undo" /></button>}
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editing && <TransactionModal editing={editing} onClose={() => setEditing(null)} />}
      {reversing && <ReverseModal tx={reversing} onClose={() => setReversing(null)} />}
    </>
  );
}

export function ReverseModal({ tx, onClose }: { tx: TransactionDTO; onClose: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, control, handleSubmit, formState: { errors } } = useForm<{ person: string; reason: string }>({ defaultValues: { person: '', reason: '' } });
  const m = useFinancialMutation((v: { person: string; reason: string }, key) =>
    api('POST', `/transactions/${tx.id}/reverse`, { createdByPersonId: v.person, reason: v.reason }, { key }));
  const linked = tx.billOccurrenceId ? 'A conta fixa volta a ficar pendente.' : tx.payrollId ? 'O salário volta a ficar "a receber".' : tx.goalId ? 'A reserva no plano também será desfeita.' : null;
  return (
    <Modal title="Estornar este movimento?" description="O registro fica no histórico como estornado e todos os saldos e totais são recalculados." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 20 }}>
        <Icon name="list" />
        <p><strong>{tx.description}</strong><br /><Money value={tx.amount} /> · {formatDate(tx.date, 'full')} · {KIND_LABEL[tx.kind]}{linked && <><br />{linked}</>}</p>
      </div>
      <form noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try { await m.mutateAsync(v); toast('Estorno registrado. Valores atualizados.'); onClose(); }
        catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível estornar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está registrando o estorno.' }} render={({ field }) => (
            <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} label="Quem está estornando?" />
          )} />
          <Field label="Motivo" htmlFor="rev-reason" full error={errors.reason?.message}>
            <input id="rev-reason" maxLength={140} placeholder="Ex.: lançado em duplicidade" {...register('reason', { required: 'Informe o motivo.', validate: (v) => v.trim().length > 0 || 'Informe o motivo.' })} />
          </Field>
        </div>
        <FormFooter onCancel={onClose} label="Estornar" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}
