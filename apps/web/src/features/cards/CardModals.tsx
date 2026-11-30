import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { CardInvoiceDTO, CardSummaryDTO } from '@elo/shared/types';
import { installmentPlan, invoiceDates } from '@elo/shared/cards';
import { parseUserMoney } from '@elo/shared/money';
import { formatDate, isISODate, monthLabel } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useAccounts, useCards, useCategories, useFinancialMutation, useInvoiceItems } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { useToast } from '../../app/toast';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice, PersonTag, errProps, useMoneyText } from '../../components/ui';

export const STATUS_PILL: Record<CardInvoiceDTO['status'], [string, string]> = {
  aberta: ['info', 'Aberta'], fechada: ['warning', 'Fechada'], vencida: ['danger', 'Vencida'], paga: ['success', 'Paga'],
  parcial: ['warning', 'Paga em parte'], sem_lancamentos: ['muted', 'Sem compras'],
};
export const shortMonth = (ym: string) => `${monthLabel(ym, false).slice(0, 3)}/${ym.slice(2, 4)}`;

/* ---------------- Novo cartão ---------------- */
interface CardForm { name: string; brand: string; institution: string; closingDay: string; dueDay: string; limit: string; person: string }

export function CreditCardModal({ onClose }: { onClose: () => void }) {
  const { today: hoje } = useHousehold();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, watch, formState: { errors } } = useForm<CardForm>({ defaultValues: { name: '', brand: '', institution: '', closingDay: '', dueDay: '', limit: '', person: '' } });
  const cl = Number(watch('closingDay'));
  const du = Number(watch('dueDay'));
  const valid = cl >= 1 && cl <= 31 && du >= 1 && du <= 31 && cl !== du;
  const m = useFinancialMutation((f: CardForm, key) => api('POST', '/cards', {
    name: f.name, brand: f.brand || null, institution: f.institution || null, closingDay: Number(f.closingDay), dueDay: Number(f.dueDay),
    creditLimit: f.limit ? parseUserMoney(f.limit) : null, createdByPersonId: f.person,
  }, { key }));
  const day = (v: string) => (Number(v) >= 1 && Number(v) <= 31 && Number.isInteger(Number(v))) || 'Dia entre 1 e 31.';
  return (
    <Modal title="Um cartão para o casal." description="O fechamento e o vencimento definem em qual fatura cada compra cai. Eles não mudam depois." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Cartão cadastrado.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Nome do cartão" htmlFor="cc-name" full error={errors.name?.message}><input id="cc-name" maxLength={60} placeholder="Ex.: Nubank do casal" {...register('name', { required: 'Dê um nome ao cartão.' })} {...errProps('cc-name', errors.name?.message)} /></Field>
          <Field label="Dia do fechamento" htmlFor="cc-close" error={errors.closingDay?.message}><input id="cc-close" type="number" min={1} max={31} inputMode="numeric" {...register('closingDay', { validate: day })} {...errProps('cc-close', errors.closingDay?.message)} /></Field>
          <Field label="Dia do vencimento" htmlFor="cc-due" error={errors.dueDay?.message}><input id="cc-due" type="number" min={1} max={31} inputMode="numeric" {...register('dueDay', { validate: (v) => day(v) === true ? (Number(v) !== cl || 'Diferente do fechamento.') : day(v) })} {...errProps('cc-due', errors.dueDay?.message)} /></Field>
          <Field label="Limite (opcional)" htmlFor="cc-limit"><input id="cc-limit" inputMode="decimal" placeholder="0,00" {...register('limit', { validate: (v) => !v || parseUserMoney(v) !== null || 'Valor inválido.' })} /></Field>
          <Field label="Bandeira (opcional)" htmlFor="cc-brand"><input id="cc-brand" maxLength={30} placeholder="Visa, Mastercard…" {...register('brand')} /></Field>
          <Field label="Banco (opcional)" htmlFor="cc-inst" full><input id="cc-inst" maxLength={80} {...register('institution')} /></Field>
          {valid && (() => {
            const today = hoje.slice(0, 7);
            const d = invoiceDates(today, cl, du);
            return <p className="plan-preview" style={{ gridColumn: '1/-1', margin: 0 }}>Exemplo: a fatura de <strong>{monthLabel(today)}</strong> fecha em <strong>{formatDate(d.closing, 'full')}</strong> e vence em <strong>{formatDate(d.due, 'full')}</strong>. Compras a partir do dia {cl} entram na fatura seguinte — é o melhor dia de compra.</p>;
          })()}
        </div>
        <FormFooter onCancel={onClose} label="Salvar cartão" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

/* ---------------- Compra no cartão ---------------- */
interface PurchaseForm { cardId: string; description: string; amount: string; installments: string; date: string; categoryId: string; scope: 'shared' | 'personal'; person: string }

export function CardPurchaseModal({ onClose, cardId }: { onClose: () => void; cardId?: string }) {
  const { today } = useHousehold();
  const toast = useToast();
  const cards = useCards();
  const categories = useCategories();
  const fmt = useMoneyText();
  const [error, setError] = useState<string | null>(null);
  const list = cards.data?.items ?? [];
  const { register, handleSubmit, control, watch, setValue, formState: { errors } } = useForm<PurchaseForm>({
    defaultValues: { cardId: cardId ?? '', description: '', amount: '', installments: '1', date: today, categoryId: '', scope: 'shared', person: '' },
  });
  // O formulário pode nascer antes da lista de cartões: seleciona o primeiro quando chegar.
  useEffect(() => { if (!watch('cardId') && list[0]) setValue('cardId', list[0].account.id); }, [list, setValue, watch]);
  const sel = list.find((c) => c.account.id === (watch('cardId') || list[0]?.account.id));
  const amount = parseUserMoney(watch('amount') || '');
  const n = Number(watch('installments'));
  const date = watch('date');
  const plan = useMemo(() => (sel && amount && Number(amount) > 0 && isISODate(date) && n >= 1)
    ? installmentPlan(date, amount, n, sel.account.closingDay!, sel.account.dueDay!) : null, [sel, amount, n, date]);

  const m = useFinancialMutation((f: PurchaseForm, key) => api<{ firstInvoice: { month: string; due: string }; overLimit: boolean }>('POST', '/cards/purchases', {
    cardAccountId: f.cardId || list[0]?.account.id, description: f.description, totalAmount: parseUserMoney(f.amount), installments: Number(f.installments),
    purchaseDate: f.date, categoryId: f.categoryId || null, scope: f.scope, createdByPersonId: f.person,
  }, { key }));

  if (cards.isLoading) return <Modal title="Compra no cartão." onClose={onClose}><LoadingState /></Modal>;
  if (!list.length) {
    return (
      <Modal title="Compra no cartão." onClose={onClose}>
        <EmptyState icon="wallet">Cadastre um cartão primeiro em Carteira → Cartões.</EmptyState>
      </Modal>
    );
  }

  return (
    <Modal title="Compra no cartão." description="Cada parcela entra como despesa no mês da fatura em que cai. O saldo da conta só muda quando vocês pagam a fatura." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try {
          const r = await m.mutateAsync(f);
          toast(`Compra registrada: ${n > 1 ? `${n}x, ` : ''}1ª parcela na fatura de ${monthLabel(r.firstInvoice.month)} (vence ${formatDate(r.firstInvoice.due, 'full')}).${r.overLimit ? ' Atenção: acima do limite.' : ''}`);
          onClose();
        } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Cartão" htmlFor="cp-card" full>
            <select id="cp-card" {...register('cardId')}>{list.map((c) => <option key={c.account.id} value={c.account.id}>{c.account.name} · fecha dia {c.account.closingDay}, vence dia {c.account.dueDay}</option>)}</select>
          </Field>
          <Field label="Descrição" htmlFor="cp-desc" full error={errors.description?.message}><input id="cp-desc" maxLength={80} placeholder="Ex.: geladeira nova" {...register('description', { required: 'Descreva a compra.' })} {...errProps('cp-desc', errors.description?.message)} /></Field>
          <Field label="Valor total (R$)" htmlFor="cp-amount" error={errors.amount?.message}><input id="cp-amount" inputMode="decimal" placeholder="0,00" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe o valor total.' })} {...errProps('cp-amount', errors.amount?.message)} /></Field>
          <Field label="Parcelas" htmlFor="cp-n">
            <select id="cp-n" {...register('installments')}>{Array.from({ length: 24 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k === 1 ? 'À vista (1x)' : `${k}x`}</option>)}</select>
          </Field>
          <Field label="Data da compra" htmlFor="cp-date" error={errors.date?.message}><input id="cp-date" type="date" {...register('date', { validate: (v) => isISODate(v) || 'Data inválida.' })} /></Field>
          <Field label="Categoria" htmlFor="cp-cat"><select id="cp-cat" {...register('categoryId')}><option value="">Sem categoria</option>{categories.data?.filter((c) => c.kind === 'expense' && !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Esta compra é" htmlFor="cp-scope" full><select id="cp-scope" {...register('scope')}><option value="shared">Compartilhada</option><option value="personal">Pessoal</option></select></Field>
          {plan && (
            <div className="plan-preview" style={{ gridColumn: '1/-1' }} aria-live="polite">
              <strong>1ª fatura: {monthLabel(plan[0]!.invoice.month)}</strong> — fecha em {formatDate(plan[0]!.invoice.closing, 'full')} e vence em <strong>{formatDate(plan[0]!.invoice.due, 'full')}</strong>.
              {n > 1 && <ol>{plan.slice(0, 4).map((p) => <li key={p.number}>{p.number}/{n}: {fmt(p.amount)} · vence {formatDate(p.invoice.due, 'full')}</li>)}{n > 4 && <li>… até {formatDate(plan[n - 1]!.invoice.due, 'full')}</li>}</ol>}
              {sel?.availableLimit && amount && Number(amount) > Number(sel.availableLimit) && <p style={{ margin: '8px 0 0', color: 'var(--amber)' }}>Acima do limite disponível ({fmt(sel.availableLimit)}).</p>}
            </div>
          )}
        </div>
        <FormFooter onCancel={onClose} label="Registrar compra" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

/* ---------------- Pagar fatura ---------------- */
export function PayInvoiceModal({ invoice, onClose }: { invoice: CardInvoiceDTO; onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const cash = accounts.data?.items.filter((a) => a.kind === 'cash') ?? [];
  const { register, handleSubmit, control, formState: { errors } } = useForm({ defaultValues: { amount: invoice.remaining.replace('.', ','), date: today, from: '', person: '' } });
  const m = useFinancialMutation((f: { amount: string; date: string; from: string; person: string }, key) => api<{ remaining: string; negativeBalance: boolean }>('POST', `/cards/${invoice.cardId}/pay`, {
    invoiceMonth: invoice.month, amount: parseUserMoney(f.amount), date: f.date, fromAccountId: f.from || cash[0]?.id, createdByPersonId: f.person,
  }, { key }));
  return (
    <Modal title="Pagar a fatura." description="Sai do disponível e abate a dívida do cartão. Não conta como despesa de novo: as parcelas já contaram." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 20 }}><Icon name="wallet" /><p><strong>{invoice.cardName} · fatura de {monthLabel(invoice.month)}</strong><br />Total <Money value={invoice.total} /> · já pago <Money value={invoice.paid} /> · vence {formatDate(invoice.due, 'full')}</p></div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try {
          const r = await m.mutateAsync(f);
          toast(Number(r.remaining) > 0 ? 'Pagamento parcial registrado.' : r.negativeBalance ? 'Fatura paga. Atenção: saldo negativo.' : 'Fatura paga. Uma preocupação a menos.');
          onClose();
        } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível registrar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está registrando.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} label="Quem está registrando?" />} />
          <Field label="Valor pago (R$)" htmlFor="pi-amt" error={errors.amount?.message}><input id="pi-amt" inputMode="decimal" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe o valor.' })} /></Field>
          <Field label="Data do pagamento" htmlFor="pi-date"><input id="pi-date" type="date" {...register('date')} /></Field>
          <Field label="Pagar com" htmlFor="pi-from" full><select id="pi-from" {...register('from')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <FormFooter onCancel={onClose} label="Confirmar pagamento" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

/* ---------------- Itens da fatura ---------------- */
export function InvoiceItemsModal({ invoice, onClose, onPay }: { invoice: CardInvoiceDTO; onClose: () => void; onPay?: () => void }) {
  const q = useInvoiceItems(invoice.cardId, invoice.month);
  const [cls, label] = STATUS_PILL[invoice.status];
  return (
    <Modal large title={`Fatura de ${monthLabel(invoice.month)}`} description={`${invoice.cardName} · fecha ${formatDate(invoice.closing, 'full')} · vence ${formatDate(invoice.due, 'full')}`} onClose={onClose}>
      <div className="invoice-box" style={{ marginTop: 0, marginBottom: 16 }}>
        <div><small>Total da fatura</small><strong><Money value={invoice.total} /></strong><span className={`pill ${cls}`}>{label}</span></div>
        <div><small>Falta pagar</small><strong><Money value={invoice.remaining} /></strong><span>Pago: <Money value={invoice.paid} /></span></div>
      </div>
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <ul className="history-list">
          {q.data!.map((t) => (
            <li key={t.id} className={t.status === 'reversed' ? 'reversed-row' : ''}>
              <span>
                {t.kind === 'card_payment' ? 'Pagamento' : t.description}
                <small>{t.kind === 'card_payment' ? `em ${formatDate(t.date, 'full')}` : `${t.installmentCount && t.installmentCount > 1 ? `Parcela ${t.installmentNumber}/${t.installmentCount}` : 'À vista'}${t.categoryName ? ` · ${t.categoryName}` : ''}`}</small>
              </span>
              <span className="row-actions"><PersonTag personId={t.createdByPersonId} /><b><Money value={t.amount} sign={t.kind === 'card_payment' ? '−' : undefined} /></b></span>
            </li>
          ))}
          {!q.data!.length && <li>Nenhum lançamento nesta fatura.</li>}
        </ul>
      )}
      {onPay && Number(invoice.remaining) > 0 && <div className="form-footer"><button type="button" className="button primary" onClick={onPay}><Icon name="check" />Pagar fatura</button></div>}
    </Modal>
  );
}

export type { CardSummaryDTO };
