import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { BillOccurrenceDTO, BillRuleDTO } from '@elo/shared/types';
import { parseUserMoney } from '@elo/shared/money';
import { formatDate, isISODate, monthLabel } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useAccounts, useBillRules, useBills, useCategories, useFinancialMutation } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { useToast } from '../../app/toast';
import { PageHeading, useView } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { InvoicesDueSection } from '../cards/InvoicesDueSection';
import { EmptyState, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice, PersonTag, StatCard, errProps } from '../../components/ui';

const PILL: Record<string, [string, string]> = {
  pago: ['success', 'Pago'], vencido: ['danger', 'Vencido'], vence_hoje: ['warning', 'Vence hoje'], a_vencer: ['warning', 'A vencer'],
  previsto: ['info', 'Previsto'], cancelado: ['muted', 'Cancelado'],
};

export function BillsPage() {
  const { month, person } = useView();
  const q = useBills(month, person);
  const rules = useBillRules();
  const [modal, setModal] = useState<null | { type: 'new' } | { type: 'pay' | 'edit' | 'delete'; occ: BillOccurrenceDTO }>(null);
  const t = q.data?.totals;

  const rows = (list: BillOccurrenceDTO[]) => list.map((o) => {
    const [cls, label] = PILL[o.displayStatus] ?? ['', o.displayStatus];
    const rule = rules.data?.find((r) => r.id === o.ruleId);
    return (
      <tr key={o.id} className={o.status === 'canceled' ? 'reversed-row' : ''}>
        <td><div className="transaction-name"><span className="category-icon"><Icon name={o.categoryIcon ?? 'calendar'} /></span><span>{o.description}<small>{o.categoryName ?? 'Conta fixa'}{o.competence !== month ? ` · competência ${o.competence.slice(5)}/${o.competence.slice(0, 4)}` : ''}</small></span></div></td>
        <td>{formatDate(o.dueDate)}<small style={{ display: 'block', fontSize: 11, color: '#a596b0', marginTop: 5 }}>{rule ? `Todo dia ${rule.dueDay}${rule.paused ? ' · pausada' : ''}` : ''}</small></td>
        <td className="hide-mobile"><PersonTag personId={o.responsiblePersonId} /></td>
        <td><span className={`pill ${cls}`}>{label}</span>{o.paidDate && <small style={{ display: 'block', fontSize: 11, color: '#a596b0', marginTop: 5 }}>em {formatDate(o.paidDate)}</small>}</td>
        <td className="amount"><Money value={o.paidAmount ?? o.expectedAmount} /></td>
        <td>
          <span className="row-actions">
            {o.status === 'pending' && <button type="button" className="button quiet" style={{ fontSize: 12, minHeight: 32, padding: '8px 11px' }} onClick={() => setModal({ type: 'pay', occ: o })}>Marcar como pago</button>}
            {o.status === 'paid' && <span style={{ color: '#87a88c' }}><Icon name="check" label="Pago" /></span>}
            {o.status === 'pending' && <button type="button" className="icon-button" onClick={() => setModal({ type: 'edit', occ: o })} aria-label={`Editar ${o.description}`}><Icon name="edit" /></button>}
            {o.status !== 'canceled' && <button type="button" className="icon-button" onClick={() => setModal({ type: 'delete', occ: o })} aria-label={`Excluir ${o.description}`} title="Excluir"><Icon name="trash" /></button>}
          </span>
        </td>
      </tr>
    );
  });

  return (
    <>
      <PageHeading title="Tudo no seu tempo." subtitle="Contas fixas e faturas de cartão: os vencimentos do mês, sem surpresas." people
        action={<button type="button" className="button primary" onClick={() => setModal({ type: 'new' })}><Icon name="plus" />Nova conta</button>} />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : t && (
        <>
          <div className="three-grid section-gap mobile-stats">
            <StatCard label={`Compromissos de ${monthLabel(month, false)}`} value={t.committed} note={`${t.counts.total} contas recorrentes`} />
            <StatCard label="Ainda a pagar" value={t.pending} color="#bd9a79" note={`${t.counts.pending} vencimentos para acompanhar`} />
            <StatCard label="Já está em dia" value={t.paid} color="#87a88c" note={`${t.counts.paid} contas pagas`} />
          </div>
          <InvoicesDueSection month={month} />
          {q.data!.overdueFromPrevious.length > 0 && (
            <section className="card section-card table-card section-gap">
              <div className="card-head"><div><h2>Pendências de meses anteriores</h2><p>Pagar agora baixa a competência original e registra a saída na data do pagamento.</p></div></div>
              <div className="table-wrapper"><table className="full-table"><thead><tr><th>Conta fixa</th><th>Vencimento</th><th className="hide-mobile">Responsável</th><th>Status</th><th>Valor</th><th>Ações</th></tr></thead><tbody>{rows(q.data!.overdueFromPrevious)}</tbody></table></div>
            </section>
          )}
          <section className="card section-card table-card">
            <div className="card-head"><div><h2>Nosso calendário de contas</h2><p>O vencimento se repete no dia escolhido; em meses curtos, fica no último dia. Nenhum pagamento é feito automaticamente.</p></div></div>
            {q.data!.items.length ? (
              <div className="table-wrapper"><table className="full-table"><thead><tr><th>Conta fixa</th><th>Vencimento</th><th className="hide-mobile">Responsável</th><th>Status</th><th>Valor</th><th>Ações</th></tr></thead><tbody>{rows(q.data!.items)}</tbody></table></div>
            ) : <EmptyState icon="calendar" action={<button type="button" className="text-button" onClick={() => setModal({ type: 'new' })}>Cadastrar a primeira</button>}>Nenhuma conta fixa nesta competência.</EmptyState>}
          </section>
        </>
      )}
      {modal?.type === 'new' && <RuleModal onClose={() => setModal(null)} />}
      {modal?.type === 'pay' && <PayModal occ={modal.occ} onClose={() => setModal(null)} />}
      {modal?.type === 'delete' && <DeleteBillModal occ={modal.occ} rule={rules.data?.find((r) => r.id === modal.occ.ruleId)} onClose={() => setModal(null)} />}
      {modal?.type === 'edit' && <EditOccurrenceModal occ={modal.occ} rule={rules.data?.find((r) => r.id === modal.occ.ruleId)} onClose={() => setModal(null)} />}
    </>
  );
}

interface RuleForm { description: string; amount: string; dueDay: string; categoryId: string; responsible: string; accountId: string; startMonth: string; endMonth: string; person: string }

function RuleModal({ onClose }: { onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const cats = useCategories();
  const accounts = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, formState: { errors } } = useForm<RuleForm>({ defaultValues: { startMonth: today.slice(0, 7), endMonth: '', description: '', amount: '', dueDay: '', categoryId: '', responsible: '', accountId: '', person: '' } });
  const m = useFinancialMutation((f: RuleForm, key) => api('POST', '/bill-rules', {
    description: f.description, expectedAmount: parseUserMoney(f.amount), dueDay: Number(f.dueDay), categoryId: f.categoryId || null,
    responsiblePersonId: f.responsible, preferredAccountId: f.accountId || null, startMonth: f.startMonth, endMonth: f.endMonth || null, createdByPersonId: f.person,
  }, { key }));
  return (
    <Modal title="Mais uma conta organizada." description="Defina o vencimento e quem acompanha este compromisso." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Conta fixa salva no calendário.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Nome da conta" htmlFor="r-desc" full error={errors.description?.message}><input id="r-desc" maxLength={60} placeholder="Ex.: aluguel" {...register('description', { required: 'Dê um nome à conta.' })} {...errProps('r-desc', errors.description?.message)} /></Field>
          <Field label="Valor previsto (R$)" htmlFor="r-amt" error={errors.amount?.message}><input id="r-amt" inputMode="decimal" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe um valor maior que zero.' })} {...errProps('r-amt', errors.amount?.message)} /></Field>
          <Field label="Dia do vencimento" htmlFor="r-day" error={errors.dueDay?.message}><input id="r-day" type="number" min={1} max={31} {...register('dueDay', { validate: (v) => (Number(v) >= 1 && Number(v) <= 31 && Number.isInteger(Number(v))) || 'Dia entre 1 e 31.' })} {...errProps('r-day', errors.dueDay?.message)} /></Field>
          <Field label="Categoria" htmlFor="r-cat"><select id="r-cat" {...register('categoryId')}><option value="">Sem categoria</option>{cats.data?.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Controller name="responsible" control={control} rules={{ required: 'Escolha o responsável.' }} render={({ field }) => (
            <Field label="Responsável" htmlFor="r-resp" error={errors.responsible?.message}><ResponsibleSelect id="r-resp" value={field.value} onChange={field.onChange} /></Field>
          )} />
          <Field label="Conta preferida para pagar" htmlFor="r-acc"><select id="r-acc" {...register('accountId')}><option value="">Escolher no pagamento</option>{accounts.data?.items.filter((a) => a.kind === 'cash').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Começa em" htmlFor="r-start"><input id="r-start" type="month" {...register('startMonth', { required: true })} /></Field>
          <Field label="Termina em (opcional)" htmlFor="r-end"><input id="r-end" type="month" {...register('endMonth')} /></Field>
        </div>
        <FormFooter onCancel={onClose} label="Salvar conta" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function ResponsibleSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { people } = useHousehold();
  return <select id={id} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Escolha…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
}

function PayModal({ occ, onClose }: { occ: BillOccurrenceDTO; onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const cash = accounts.data?.items.filter((a) => a.kind === 'cash') ?? [];
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    defaultValues: { date: today, amount: occ.expectedAmount.replace('.', ','), accountId: occ.preferredAccountId ?? '', person: '' },
  });
  const m = useFinancialMutation((f: { date: string; amount: string; accountId: string; person: string }, key) =>
    api<{ negativeBalance: boolean }>('POST', `/bill-occurrences/${occ.id}/pay`, { date: f.date, amount: parseUserMoney(f.amount), accountId: f.accountId || cash[0]?.id, createdByPersonId: f.person }, { key }));
  return (
    <Modal title="Mais uma conta em dia." description="Registre o pagamento feito. O Elo não realiza transferências." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 22 }}><Icon name={occ.categoryIcon ?? 'calendar'} /><p><strong>{occ.description} · <Money value={occ.expectedAmount} /></strong><br />Competência {occ.competence.slice(5)}/{occ.competence.slice(0, 4)} · vencimento {formatDate(occ.dueDate, 'full')}</p></div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { const r = await m.mutateAsync(f); toast(r.negativeBalance ? 'Pagamento registrado. Atenção: saldo negativo.' : 'Pagamento registrado. O saldo já foi atualizado.'); onClose(); }
        catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível registrar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está registrando o pagamento.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} label="Quem está registrando?" />} />
          <Field label="Data do pagamento" htmlFor="p-date" error={errors.date?.message} hint="A saída entra no mês desta data."><input id="p-date" type="date" {...register('date', { validate: (v) => isISODate(v) || 'Data inválida.' })} /></Field>
          <Field label="Valor pago (R$)" htmlFor="p-amt" error={errors.amount?.message}><input id="p-amt" inputMode="decimal" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe o valor pago.' })} /></Field>
          <Field label="Conta de pagamento" htmlFor="p-acc" full><select id="p-acc" {...register('accountId')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <FormFooter onCancel={onClose} label="Confirmar pagamento" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function EditOccurrenceModal({ occ, rule, onClose }: { occ: BillOccurrenceDTO; rule?: BillRuleDTO; onClose: () => void }) {
  const toast = useToast();
  const [scope, setScope] = useState<'this' | 'future'>('this');
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    defaultValues: { amount: occ.expectedAmount.replace('.', ','), dueDate: occ.dueDate, dueDay: String(rule?.dueDay ?? ''), description: rule?.description ?? occ.description, paused: rule?.paused ?? false, cancel: false, person: '' },
  });
  type F = { amount: string; dueDate: string; dueDay: string; description: string; paused: boolean; cancel: boolean; person: string };
  const m = useFinancialMutation((f: F, key) => scope === 'this'
    ? api('PATCH', `/bill-occurrences/${occ.id}`, f.cancel ? { cancel: true, createdByPersonId: f.person } : { expectedAmount: parseUserMoney(f.amount), dueDate: f.dueDate, createdByPersonId: f.person }, { key })
    : api('PATCH', `/bill-rules/${occ.ruleId}`, { description: f.description, expectedAmount: parseUserMoney(f.amount), dueDay: Number(f.dueDay), paused: f.paused, applyFrom: occ.competence, createdByPersonId: f.person }, { key }));
  return (
    <Modal title="Ajustar uma conta." description="Escolha se a mudança vale só para esta ocorrência ou também para as próximas. Pagamentos já feitos nunca mudam." onClose={onClose}>
      <div className="choice-cards" role="group" aria-label="Alcance da alteração">
        <button type="button" className={`choice-card ${scope === 'this' ? 'chosen' : ''}`} aria-pressed={scope === 'this'} onClick={() => setScope('this')}><strong>Só esta ocorrência</strong>Competência {occ.competence.slice(5)}/{occ.competence.slice(0, 4)}.</button>
        <button type="button" className={`choice-card ${scope === 'future' ? 'chosen' : ''}`} aria-pressed={scope === 'future'} onClick={() => setScope('future')}><strong>Esta e as próximas</strong>Altera a regra a partir de {monthLabel(occ.competence)}; meses anteriores ficam como estão.</button>
      </div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Conta atualizada.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está alterando.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} label="Quem está alterando?" />} />
          {scope === 'future' && <Field label="Nome" htmlFor="e-desc" full><input id="e-desc" maxLength={60} {...register('description', { required: true })} /></Field>}
          <Field label="Valor previsto (R$)" htmlFor="e-amt" error={errors.amount?.message}><input id="e-amt" inputMode="decimal" {...register('amount', { validate: (v) => parseUserMoney(v) !== null || 'Valor inválido.' })} /></Field>
          {scope === 'this'
            ? <Field label="Vencimento desta ocorrência" htmlFor="e-due"><input id="e-due" type="date" {...register('dueDate')} /></Field>
            : <Field label="Dia do vencimento" htmlFor="e-day"><input id="e-day" type="number" min={1} max={31} {...register('dueDay')} /></Field>}
          {scope === 'this'
            ? null
            : <label className="checkbox field full"><input type="checkbox" {...register('paused')} /> Pausar a conta a partir deste mês</label>}
        </div>
        <FormFooter onCancel={onClose} label="Salvar" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function DeleteBillModal({ occ, rule, onClose }: { occ: BillOccurrenceDTO; rule?: BillRuleDTO; onClose: () => void }) {
  const toast = useToast();
  const paid = occ.status === 'paid';
  const [scope, setScope] = useState<'this' | 'future'>(paid ? 'future' : 'this');
  const [person, setPerson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mes = monthLabel(occ.competence);
  const wholeRule = !!rule && occ.competence <= rule.startMonth;
  const m = useFinancialMutation((_: null, key) => api<{ ruleDeleted: boolean; canceled: number }>('POST', `/bill-occurrences/${occ.id}/delete`, { scope, createdByPersonId: person }, { key }));
  return (
    <Modal title={`Excluir "${occ.description}"?`} description="Meses já pagos continuam no histórico: o pagamento é uma despesa em Lançamentos (para removê-lo, estorne o lançamento)." onClose={onClose}>
      <div className="choice-cards" role="group" aria-label="O que excluir">
        <button type="button" className={`choice-card ${scope === 'this' ? 'chosen' : ''}`} aria-pressed={scope === 'this'} disabled={paid} onClick={() => setScope('this')}>
          <strong>Só {mes}</strong>{paid ? 'Este mês já foi pago — estorne o pagamento para removê-lo.' : 'Os outros meses continuam como estão.'}
        </button>
        <button type="button" className={`choice-card ${scope === 'future' ? 'chosen' : ''}`} aria-pressed={scope === 'future'} onClick={() => setScope('future')}>
          <strong>{paid ? 'Os próximos meses' : `${mes} e os próximos`}</strong>{wholeRule ? 'A conta fixa deixa de existir.' : 'A recorrência para a partir daqui; meses anteriores ficam no histórico.'}
        </button>
      </div>
      <form noValidate onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!person) return setError('Escolha quem está excluindo.');
        try {
          const r = await m.mutateAsync(null);
          toast(r.ruleDeleted ? 'Conta fixa excluída.' : scope === 'this' ? `Excluída de ${mes}.` : 'Recorrência encerrada. O histórico pago foi mantido.');
          onClose();
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Não foi possível excluir.'); }
      }}>
        <div className="form-grid"><PersonChoice value={person} onChange={setPerson} label="Quem está excluindo?" /></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-footer">
          <button type="button" className="button secondary" onClick={onClose}>Manter</button>
          <button type="submit" className="button danger" disabled={m.isPending}><Icon name="trash" />{m.isPending ? 'Excluindo…' : 'Excluir'}</button>
        </div>
      </form>
    </Modal>
  );
}
