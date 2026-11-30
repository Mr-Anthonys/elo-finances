import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { parseUserMoney } from '@elo/shared/money';
import { isISODate } from '@elo/shared/dates';
import type { TransactionDTO } from '@elo/shared/types';
import { api, ApiError } from '../../lib/api';
import { useAccounts, useCategories, useFinancialMutation } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { useToast } from '../../app/toast';
import { Field, FormFooter, Modal, PersonChoice, errProps } from '../../components/ui';

export type TxKind = 'expense' | 'income' | 'transfer';

const schema = z.object({
  kind: z.enum(['expense', 'income', 'transfer']),
  createdByPersonId: z.string({ error: 'Escolha quem está incluindo.' }).min(1, 'Escolha quem está incluindo.'),
  description: z.string().trim().min(1, 'Descreva o movimento.').max(80),
  amount: z.string().refine((v) => { const m = parseUserMoney(v); return !!m && Number(m) > 0; }, 'Informe um valor maior que zero (ex.: 1.234,56).'),
  date: z.string().refine(isISODate, 'Informe uma data válida.'),
  categoryId: z.string().optional(),
  accountId: z.string().optional(),
  fromAccountId: z.string().optional(),
  toAccountId: z.string().optional(),
  scope: z.enum(['shared', 'personal']),
  competence: z.string().optional(),
  beneficiaryPersonId: z.string().optional(),
}).superRefine((v, ctx) => {
  if (v.kind !== 'transfer' && !v.accountId) ctx.addIssue({ code: 'custom', path: ['accountId'], message: 'Escolha a conta.' });
  if (v.kind === 'transfer') {
    if (!v.fromAccountId) ctx.addIssue({ code: 'custom', path: ['fromAccountId'], message: 'Escolha a origem.' });
    if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Escolha o destino.' });
    if (v.fromAccountId && v.fromAccountId === v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Escolha contas diferentes.' });
  }
  if (v.competence && !/^\d{4}-\d{2}$/.test(v.competence)) ctx.addIssue({ code: 'custom', path: ['competence'], message: 'Mês inválido.' });
});
type Form = z.infer<typeof schema>;

export function TransactionModal({ onClose, initialKind = 'expense', editing, defaultDate }: { onClose: () => void; initialKind?: TxKind; editing?: TransactionDTO; defaultDate?: string }) {
  const { today, people } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const categories = useCategories();
  const [serverError, setServerError] = useState<string | null>(null);
  const editKind: TxKind | undefined = editing ? (editing.kind === 'income' || editing.kind === 'expense' ? editing.kind : 'transfer') : undefined;

  const { register, handleSubmit, control, watch, setValue, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: editing
      ? {
          kind: editKind, description: editing.description, amount: editing.amount.replace('.', ','), date: editing.date,
          categoryId: editing.categoryId ?? '', accountId: editing.accountId ?? '', fromAccountId: editing.accountId ?? '', toAccountId: editing.counterAccountId ?? '',
          scope: editing.scope, competence: editing.competence ?? '', beneficiaryPersonId: editing.beneficiaryPersonId ?? '', createdByPersonId: '',
        }
      : { kind: initialKind, scope: 'shared', date: defaultDate ?? today, description: '', amount: '', createdByPersonId: '', competence: '', beneficiaryPersonId: '' },
  });
  const kind = watch('kind');
  const cash = accounts.data?.items.filter((a) => a.kind === 'cash') ?? [];
  const all = accounts.data?.items.filter((a) => a.kind !== 'credit_card') ?? [];
  const cats = categories.data?.filter((c) => c.kind === kind && !c.archived) ?? [];
  const from = all.find((a) => a.id === watch('fromAccountId'));
  const to = all.find((a) => a.id === watch('toAccountId'));
  const derived = from && to ? (from.kind === 'cash' && to.kind === 'investment' ? 'Aporte: sai do disponível e entra nos investimentos. Não é despesa.' : from.kind === 'investment' && to.kind === 'cash' ? 'Resgate: volta para o disponível. Não é receita.' : 'Transferência entre contas do mesmo tipo. Não altera receitas nem despesas.') : null;

  const mutation = useFinancialMutation(async (f: Form, key) => {
    const amount = parseUserMoney(f.amount)!;
    if (editing) {
      const body: Record<string, unknown> = { createdByPersonId: f.createdByPersonId, description: f.description };
      if (amount !== editing.amount) body.amount = amount;
      if (f.date !== editing.date) body.date = f.date;
      if (editing.kind === 'income' || editing.kind === 'expense') {
        body.categoryId = f.categoryId || null;
        body.scope = f.scope;
        if (f.accountId && f.accountId !== editing.accountId) body.accountId = f.accountId;
        if ((f.competence || null) !== editing.competence) body.competence = f.competence || null;
        body.beneficiaryPersonId = f.beneficiaryPersonId || null;
      }
      return api('PATCH', `/transactions/${editing.id}`, body, { key });
    }
    if (f.kind === 'transfer') {
      return api('POST', '/transfers', { kind: 'transfer', description: f.description, amount, date: f.date, fromAccountId: f.fromAccountId, toAccountId: f.toAccountId, createdByPersonId: f.createdByPersonId }, { key });
    }
    return api<{ negativeBalance?: boolean }>('POST', '/transactions', {
      kind: f.kind, description: f.description, amount, date: f.date, accountId: f.accountId, categoryId: f.categoryId || null,
      scope: f.scope, competence: f.competence || null, beneficiaryPersonId: f.beneficiaryPersonId || null, createdByPersonId: f.createdByPersonId,
    }, { key });
  });

  const onSubmit = handleSubmit(async (f) => {
    setServerError(null);
    try {
      const res = (await mutation.mutateAsync(f)) as { negativeBalance?: boolean; kind?: string };
      toast(res?.negativeBalance ? 'Salvo. Atenção: o saldo da conta ficou negativo.' : editing ? 'Lançamento atualizado. Totais recalculados.' : f.kind === 'transfer' ? 'Movimentação registrada na carteira.' : 'Lançamento salvo. Mais um cuidado a dois.');
      onClose();
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Não foi possível salvar.');
    }
  });

  return (
    <Modal title={editing ? 'Ajustar este movimento.' : 'Um novo movimento.'} description={editing ? 'Mudanças de valor, data ou conta geram um estorno do registro anterior e um novo lançamento, preservando o histórico.' : 'Cada escolha ajuda a contar a história financeira de vocês.'} onClose={onClose}>
      {!editing && (
        <div className="type-choice" role="group" aria-label="Tipo do lançamento">
          {([['expense', 'Despesa'], ['income', 'Receita'], ['transfer', 'Aporte / transferência']] as const).map(([k, l]) => (
            <button key={k} type="button" className={kind === k ? 'active' : ''} aria-pressed={kind === k} onClick={() => { setValue('kind', k); setValue('categoryId', ''); }}>{l}</button>
          ))}
        </div>
      )}
      <form onSubmit={onSubmit} noValidate>
        <div className="form-grid">
          <Controller name="createdByPersonId" control={control} render={({ field }) => (
            <PersonChoice value={field.value} onChange={field.onChange} error={errors.createdByPersonId?.message} label={editing ? 'Quem está alterando?' : 'Quem está incluindo?'} />
          )} />
          <Field label="Descrição" htmlFor="tx-desc" full error={errors.description?.message}>
            <input id="tx-desc" {...register('description')} maxLength={80} placeholder="Ex.: supermercado da semana" {...errProps('tx-desc', errors.description?.message)} />
          </Field>
          <Field label="Valor (R$)" htmlFor="tx-amount" error={errors.amount?.message}>
            <input id="tx-amount" {...register('amount')} inputMode="decimal" placeholder="0,00" autoComplete="off" {...errProps('tx-amount', errors.amount?.message)} />
          </Field>
          <Field label="Data" htmlFor="tx-date" error={errors.date?.message}>
            <input id="tx-date" type="date" {...register('date')} {...errProps('tx-date', errors.date?.message)} />
          </Field>
          {kind !== 'transfer' ? (
            <>
              <Field label="Categoria" htmlFor="tx-cat">
                <select id="tx-cat" {...register('categoryId')}><option value="">Sem categoria</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </Field>
              <Field label="Conta" htmlFor="tx-acc" error={errors.accountId?.message}>
                <select id="tx-acc" {...register('accountId')} {...errProps('tx-acc', errors.accountId?.message)}><option value="">Escolha…</option>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              </Field>
              <Field label="Este movimento é" htmlFor="tx-scope" hint="Pessoal é uma classificação: o acesso continua compartilhado.">
                <select id="tx-scope" {...register('scope')}><option value="shared">Compartilhado</option><option value="personal">Pessoal</option></select>
              </Field>
              <Field label="Competência (opcional)" htmlFor="tx-comp" error={errors.competence?.message} hint="Mês a que se refere, se diferente da data.">
                <input id="tx-comp" type="month" {...register('competence')} />
              </Field>
              {kind === 'income' && (
                <Field label="Beneficiário (opcional)" htmlFor="tx-benef" full hint="De quem é a renda — pode ser diferente de quem está incluindo.">
                  <select id="tx-benef" {...register('beneficiaryPersonId')}><option value="">Não informado</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                </Field>
              )}
            </>
          ) : (
            <>
              <Field label="De (origem)" htmlFor="tx-from" error={errors.fromAccountId?.message}>
                <select id="tx-from" {...register('fromAccountId')} disabled={!!editing} {...errProps('tx-from', errors.fromAccountId?.message)}><option value="">Escolha…</option>{all.map((a) => <option key={a.id} value={a.id}>{a.name}{a.kind === 'investment' ? ' (investimento)' : ''}</option>)}</select>
              </Field>
              <Field label="Para (destino)" htmlFor="tx-to" error={errors.toAccountId?.message}>
                <select id="tx-to" {...register('toAccountId')} disabled={!!editing} {...errProps('tx-to', errors.toAccountId?.message)}><option value="">Escolha…</option>{all.map((a) => <option key={a.id} value={a.id}>{a.name}{a.kind === 'investment' ? ' (investimento)' : ''}</option>)}</select>
              </Field>
              {derived && <p className="summary-box" style={{ gridColumn: '1/-1', margin: 0 }}>{derived}</p>}
            </>
          )}
        </div>
        <FormFooter onCancel={onClose} label={editing ? 'Salvar alterações' : 'Salvar lançamento'} pending={mutation.isPending} error={serverError} />
      </form>
    </Modal>
  );
}
