import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Controller, useForm } from 'react-hook-form';
import Decimal from 'decimal.js';
import type { GoalDTO } from '@elo/shared/types';
import { parseUserMoney, sub } from '@elo/shared/money';
import { formatDate, isISODate } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useAccounts, useFinancialMutation, useGoals } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { useToast } from '../../app/toast';
import { PageHeading } from '../../components/AppShell';
import { GOAL_ICON, GOAL_TONE, Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice, errProps } from '../../components/ui';

const KIND_LABEL: Record<string, string> = { emergency: 'Reserva de emergência', home: 'Casa', car: 'Carro', travel: 'Viagem', debt: 'Quitar dívidas', custom: 'Outro sonho' };

export function GoalsPage() {
  const [status, setStatus] = useState<'active' | 'completed' | 'archived'>('active');
  const q = useGoals(status);
  const navigate = useNavigate();
  const [modal, setModal] = useState<null | { type: 'new' } | { type: 'edit' | 'allocate'; goal: GoalDTO }>(null);
  return (
    <>
      <PageHeading title="Sonhar. Planejar. Realizar." subtitle="Grandes conquistas começam com pequenos passos a dois." month={false}
        action={<button type="button" className="button primary" onClick={() => setModal({ type: 'new' })}><Icon name="plus" />Novo plano</button>} />
      <div className="insight-tabs" role="tablist" aria-label="Situação dos planos">
        {([['active', 'Em andamento'], ['completed', 'Concluídos'], ['archived', 'Arquivados']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} className={status === k ? 'active' : ''} onClick={() => setStatus(k)}>{l}</button>
        ))}
      </div>
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data!.length === 0 ? (
        <section className="card section-card section-gap"><EmptyState icon="target" action={status === 'active' && <button type="button" className="text-button" onClick={() => setModal({ type: 'new' })}>Criar o primeiro plano</button>}>Nenhum plano por aqui.</EmptyState></section>
      ) : (
        <div className="three-grid section-gap">
          {q.data!.map((g) => {
            const tone = GOAL_TONE[g.kind] ?? '';
            return (
              <section className="card plan-card" key={g.id}>
                <div className="plan-top">
                  <span className={`goal-icon ${tone}`}><Icon name={GOAL_ICON[g.kind] ?? 'target'} /></span>
                  <button type="button" className="icon-button" onClick={() => setModal({ type: 'edit', goal: g })} aria-label={`Editar ${g.name}`}><Icon name="edit" /></button>
                </div>
                <h2>{g.name}</h2>
                <p>{g.reason ?? KIND_LABEL[g.kind]}</p>
                <div className="plan-amount"><Money value={g.allocated} /> <small>de <Money value={g.targetAmount} /></small></div>
                <div className={`progress ${tone}`}><span style={{ width: `${g.percent}%` }} /></div>
                <div className="goal-meta"><b>{g.percent}% do caminho</b><span>Até {formatDate(g.targetDate, 'full')}</span></div>
                {new Decimal(g.shortfall).greaterThan(0) && (
                  <p className="why" style={{ marginTop: 12 }}>O valor de mercado das contas caiu: <Money value={g.shortfall} /> desta reserva está sem cobertura no momento.</p>
                )}
                {g.kind === 'debt' && (
                  <p className="subtitle" style={{ marginTop: 10, fontSize: 13 }}>
                    {g.debtRate ? `Custo informado: ${g.debtRate.replace('.', ',')}% ${g.debtRateUnit === 'monthly' ? 'a.m.' : 'a.a.'}` : 'Custo (CET) não informado.'}
                    {g.debtBalance && <> · saldo devedor <Money value={g.debtBalance} /></>}
                  </p>
                )}
                <div className="plan-footer">
                  <small>Faltam <Money value={g.remaining} /><br />Simulação: <Money value={g.suggestedMonthly} />/mês em {g.monthsLeft} {g.monthsLeft === 1 ? 'mês' : 'meses'} (retorno zero)</small>
                  {g.status === 'active' && <button type="button" className="button quiet" onClick={() => setModal({ type: 'allocate', goal: g })}><Icon name="plus" />Guardar</button>}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <section className="insight-strip">
        <div className="insight-icon"><Icon name="spark" /></div>
        <div><strong>O melhor caminho também depende do prazo do sonho.</strong><p>Viagem, casa, carro ou dívidas: cada objetivo pede um cuidado diferente.</p></div>
        <button type="button" className="button" onClick={() => navigate('/insights')}>Ver orientações</button>
      </section>
      {modal?.type === 'new' && <GoalModal onClose={() => setModal(null)} />}
      {modal?.type === 'edit' && <GoalModal goal={modal.goal} onClose={() => setModal(null)} />}
      {modal?.type === 'allocate' && <AllocateModal goal={modal.goal} onClose={() => setModal(null)} />}
    </>
  );
}

interface GoalForm { name: string; kind: string; target: string; date: string; priority: string; reason: string; debtBalance: string; debtRate: string; debtRateUnit: string; debtTerm: string; status: string }

function GoalModal({ goal, onClose }: { goal?: GoalDTO; onClose: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const g = goal;
  const { register, handleSubmit, watch, formState: { errors } } = useForm<GoalForm>({
    defaultValues: {
      name: g?.name ?? '', kind: g?.kind ?? 'travel', target: g?.targetAmount.replace('.', ',') ?? '', date: g?.targetDate ?? '', priority: String(g?.priority ?? 3), reason: g?.reason ?? '',
      debtBalance: g?.debtBalance?.replace('.', ',') ?? '', debtRate: g?.debtRate ?? '', debtRateUnit: g?.debtRateUnit ?? 'monthly', debtTerm: String(g?.debtTermMonths ?? ''), status: g?.status ?? 'active',
    },
  });
  const kind = watch('kind');
  const m = useFinancialMutation((f: GoalForm) => {
    const body = {
      name: f.name, kind: f.kind, targetAmount: parseUserMoney(f.target), targetDate: f.date, priority: Number(f.priority), reason: f.reason || null,
      debtBalance: f.kind === 'debt' && f.debtBalance ? parseUserMoney(f.debtBalance) : null,
      debtRate: f.kind === 'debt' && f.debtRate ? f.debtRate.replace(',', '.') : null,
      debtRateUnit: f.kind === 'debt' && f.debtRate ? f.debtRateUnit : null,
      debtTermMonths: f.kind === 'debt' && f.debtTerm ? Number(f.debtTerm) : null,
      ...(g ? { status: f.status } : {}),
    };
    return g ? api('PATCH', `/goals/${g.id}`, body) : api('POST', '/goals', body);
  });
  return (
    <Modal title={g ? 'Dar forma ao nosso plano.' : 'Qual é o próximo sonho?'} description="Uma meta clara ajuda a escolher o próximo passo. O valor guardado só muda pelo botão Guardar, com histórico." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Plano salvo. O futuro ganhou mais um lugar.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Field label="Nome do plano" htmlFor="g-name" full error={errors.name?.message}><input id="g-name" maxLength={40} placeholder="Ex.: nosso próximo carro" {...register('name', { required: 'Dê um nome ao plano.' })} {...errProps('g-name', errors.name?.message)} /></Field>
          <Field label="Tipo" htmlFor="g-kind"><select id="g-kind" {...register('kind')}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Prioridade" htmlFor="g-prio"><select id="g-prio" {...register('priority')}>{[1, 2, 3, 4, 5].map((p) => <option key={p} value={p}>{p === 1 ? '1 · mais alta' : p === 5 ? '5 · mais baixa' : p}</option>)}</select></Field>
          <Field label="Valor da meta (R$)" htmlFor="g-target" error={errors.target?.message}><input id="g-target" inputMode="decimal" {...register('target', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe o valor da meta.' })} {...errProps('g-target', errors.target?.message)} /></Field>
          <Field label="Prazo" htmlFor="g-date" error={errors.date?.message}><input id="g-date" type="date" {...register('date', { validate: (v) => isISODate(v) || 'Escolha uma data.' })} /></Field>
          <Field label="Por que esse plano importa?" htmlFor="g-reason" full><input id="g-reason" maxLength={140} {...register('reason')} /></Field>
          {kind === 'debt' && (
            <>
              <div className="form-section-title">Sobre a dívida (opcional, sem estimativas)</div>
              <Field label="Saldo devedor (R$)" htmlFor="g-db"><input id="g-db" inputMode="decimal" {...register('debtBalance')} /></Field>
              <Field label="Prazo restante (meses)" htmlFor="g-dt"><input id="g-dt" type="number" min={1} {...register('debtTerm')} /></Field>
              <Field label="Taxa / CET (%)" htmlFor="g-dr" hint="Como consta no contrato."><input id="g-dr" inputMode="decimal" {...register('debtRate', { validate: (v) => !v || /^\d{1,3}([.,]\d{1,4})?$/.test(v) || 'Taxa inválida.' })} /></Field>
              <Field label="Unidade da taxa" htmlFor="g-du"><select id="g-du" {...register('debtRateUnit')}><option value="monthly">ao mês</option><option value="yearly">ao ano</option></select></Field>
            </>
          )}
          {g && (
            <Field label="Situação" htmlFor="g-status" full hint="Concluir ou arquivar não apaga o histórico. Libere a reserva se quiser usar o dinheiro em outro plano.">
              <select id="g-status" {...register('status')}><option value="active">Em andamento</option><option value="completed">Concluído</option><option value="archived">Arquivado</option></select>
            </Field>
          )}
        </div>
        <FormFooter onCancel={onClose} label="Salvar nosso plano" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

type Mode = 'new_money' | 'existing' | 'release';

function AllocateModal({ goal, onClose }: { goal: GoalDTO; onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const [mode, setMode] = useState<Mode>('new_money');
  const [error, setError] = useState<string | null>(null);
  const items = accounts.data?.items ?? [];
  const cash = items.filter((a) => a.kind === 'cash');
  const inv = items.filter((a) => a.kind === 'investment');
  const { register, handleSubmit, control, watch, formState: { errors } } = useForm({ defaultValues: { amount: '', date: today, from: cash[0]?.id ?? '', to: '', account: '', person: '' } });
  const account = items.find((a) => a.id === watch('account'));
  const free = account ? sub(account.balance, account.allocated) : null;
  type F = { amount: string; date: string; from: string; to: string; account: string; person: string };
  const m = useFinancialMutation((f: F, key) => {
    const amount = parseUserMoney(f.amount);
    const body = mode === 'new_money'
      ? { mode, amount, date: f.date, fromAccountId: f.from || cash[0]?.id, toAccountId: f.to, createdByPersonId: f.person }
      : { mode, amount, date: f.date, accountId: f.account, createdByPersonId: f.person };
    return api('POST', `/goals/${goal.id}/allocate`, body, { key });
  });
  return (
    <Modal title="Um passo mais perto." description="Escolha de onde vem o dinheiro. Metas são destinações: não somam patrimônio novo." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 18 }}><Icon name={GOAL_ICON[goal.kind] ?? 'target'} /><p><strong>{goal.name}</strong><br /><Money value={goal.allocated} /> de <Money value={goal.targetAmount} /> · faltam <Money value={goal.remaining} /></p></div>
      <div className="choice-cards" role="group" aria-label="Origem do dinheiro">
        <button type="button" className={`choice-card ${mode === 'new_money' ? 'chosen' : ''}`} aria-pressed={mode === 'new_money'} onClick={() => setMode('new_money')}><strong>Aportar dinheiro novo</strong>Sai do disponível e entra num investimento, reservado para este plano.</button>
        <button type="button" className={`choice-card ${mode === 'existing' ? 'chosen' : ''}`} aria-pressed={mode === 'existing'} onClick={() => setMode('existing')}><strong>Alocar o que já está investido</strong>Só reserva um valor livre que vocês já têm. Não muda saldos.</button>
      </div>
      {goal.allocations.length > 0 && <p style={{ margin: '-8px 0 16px' }}><button type="button" className="text-button" onClick={() => setMode('release')} aria-pressed={mode === 'release'}>Prefere liberar parte da reserva?</button></p>}
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast(mode === 'release' ? 'Reserva liberada.' : 'Mais perto do sonho.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível guardar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label={mode === 'release' ? 'Quanto liberar? (R$)' : 'Quanto vamos guardar? (R$)'} htmlFor="al-amt" error={errors.amount?.message}>
            <input id="al-amt" inputMode="decimal" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe um valor maior que zero.' })} />
          </Field>
          <Field label="Data" htmlFor="al-date"><input id="al-date" type="date" {...register('date')} /></Field>
          {mode === 'new_money' ? (
            <>
              <Field label="Sai de" htmlFor="al-from"><select id="al-from" {...register('from')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
              <Field label="Vai para (investimento)" htmlFor="al-to" error={errors.to?.message}><select id="al-to" {...register('to', { required: 'Escolha o investimento.' })}><option value="">Escolha…</option>{inv.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
              {!inv.length && <p className="why" style={{ gridColumn: '1/-1' }}>Cadastre um investimento em Nossa carteira para receber o aporte.</p>}
            </>
          ) : (
            <Field label={mode === 'release' ? 'De qual conta liberar' : 'Conta onde o dinheiro já está'} htmlFor="al-acc" full error={errors.account?.message}
              hint={mode === 'existing' && free ? <>Livre para alocar nesta conta: <Money value={free} /></> : undefined}>
              <select id="al-acc" {...register('account', { required: 'Escolha a conta.' })}>
                <option value="">Escolha…</option>
                {(mode === 'release' ? items.filter((a) => goal.allocations.some((x) => x.accountId === a.id)) : items).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}
        </div>
        <FormFooter onCancel={onClose} label={mode === 'release' ? 'Liberar' : 'Guardar no nosso plano'} pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}
