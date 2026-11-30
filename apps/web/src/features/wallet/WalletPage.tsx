import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import Decimal from 'decimal.js';
import type { AccountDTO } from '@elo/shared/types';
import { parseUserMoney, sub } from '@elo/shared/money';
import { formatDate, isISODate } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useAccountHistory, useAccounts, useFinancialMutation } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { usePrefs } from '../../app/prefs';
import { useToast } from '../../app/toast';
import { PageHeading } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { EmptyState, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice, StatCard, errProps } from '../../components/ui';
import { TransactionModal } from '../transactions/TransactionModal';
import { WalletTabs } from './WalletTabs';
import { KIND_LABEL } from '../transactions/TransactionTable';

export const SUBTYPE_LABEL: Record<string, string> = {
  checking: 'Conta corrente', savings: 'Poupança', wallet: 'Carteira/dinheiro', other_cash: 'Outra conta',
  tesouro_selic: 'Tesouro Selic', cdb: 'CDB', tesouro_ipca: 'Tesouro IPCA+', lci_lca: 'LCI/LCA', tesouro_prefixado: 'Tesouro Prefixado',
  fundo: 'Fundo', acoes: 'Ações', other_investment: 'Outro investimento',
};
const COLORS = ['#9e88df', '#a9c6b6', '#e8caa1', '#c3b4ec', '#8fb5c9', '#e0b3b0'];
const ICON: Record<string, string> = { tesouro_selic: 'shield', cdb: 'coin', tesouro_ipca: 'home', other_investment: 'chart' };

export function WalletPage() {
  const q = useAccounts();
  const { animations, setAnimations, systemReducedMotion } = usePrefs();
  const [modal, setModal] = useState<null | { type: 'account' } | { type: 'move' } | { type: 'valuation' | 'history'; account: AccountDTO }>(null);

  const items = q.data?.items ?? [];
  const cash = items.filter((a) => a.kind === 'cash');
  const inv = items.filter((a) => a.kind === 'investment');
  const totals = q.data?.totals;
  const investedNum = totals ? Number(totals.invested) : 0;
  const share = (v: string) => (investedNum > 0 ? Math.round((Number(v) / investedNum) * 100) : 0);
  let acc = 0;
  const gradient = investedNum > 0
    ? `conic-gradient(${inv.map((a, i) => { const s = acc; acc += Math.max(0, Number(a.balance)) / investedNum * 100; return `${COLORS[i % COLORS.length]} ${s}% ${acc}%`; }).join(',')})`
    : 'conic-gradient(#ece6f6 0 100%)';
  const variation = totals ? sub(totals.invested, totals.netContributed) : '0.00';

  return (
    <>
      <PageHeading title="Cuidando do nosso futuro." subtitle="O dinheiro disponível e os investimentos do casal, em um só lugar." month={false}
        action={<button type="button" className="button primary" onClick={() => setModal({ type: 'move' })}><Icon name="transfer" />Aporte ou resgate</button>} />
      <WalletTabs />
      {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : totals && (
        <>
          <div className="three-grid section-gap mobile-stats">
            <StatCard label="Patrimônio acompanhado" value={totals.tracked} note={Number(totals.cardDebt) > 0 ? <>Disponível + investimentos − <Money value={totals.cardDebt} /> nos cartões</> : 'Disponível + investimentos (metas e FGTS não somam)'} />
            <StatCard label="Saldo disponível" value={totals.available} note="Contas do casal, já descontados os aportes" />
            <StatCard label="Total investido" value={totals.invested} color="#9d82bd"
              note={<>Aportes líquidos <Money value={totals.netContributed} /> · variação registrada <Money value={variation} /></>} />
          </div>
          <div className="wide-grid section-gap">
            <section className="card section-card">
              <div className="card-head">
                <div><h2>Onde nosso dinheiro está</h2><p>Contas disponíveis e posições acompanhadas manualmente.</p></div>
                <button type="button" className="text-button" onClick={() => setModal({ type: 'account' })}>Nova conta</button>
              </div>
              {[...cash, ...inv].map((a) => (
                <div className="investment-row" key={a.id}>
                  <div className={`goal-icon ${a.kind === 'cash' ? 'green' : ''}`}><Icon name={a.kind === 'cash' ? 'bank' : ICON[a.subtype] ?? 'chart'} /></div>
                  <div className="investment-info">
                    <h3>{a.name}</h3>
                    <p>
                      {[SUBTYPE_LABEL[a.subtype] !== a.name ? SUBTYPE_LABEL[a.subtype] : null, a.institution, a.indexer, a.liquidity, a.maturityDate && `vence ${formatDate(a.maturityDate, 'full')}`].filter(Boolean).join(' • ')}
                      {a.kind === 'investment' && <><br />{a.lastValuationDate ? `Valor atualizado em ${formatDate(a.lastValuationDate, 'full')} (${a.lastValuationSource === 'manual' ? 'informado pelo casal' : a.lastValuationSource})` : 'Sem atualização de mercado: valor = aportes registrados'}</>}
                      {new Decimal(a.allocated).greaterThan(0) && <><br />Reservado para planos: <Money value={a.allocated} /></>}
                    </p>
                    {a.kind === 'investment' && (
                      <span className="row-actions" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                        <button type="button" className="text-button" onClick={() => setModal({ type: 'valuation', account: a })}>Atualizar valor</button>
                        <span aria-hidden="true">·</span>
                        <button type="button" className="text-button" onClick={() => setModal({ type: 'history', account: a })}>Histórico</button>
                      </span>
                    )}
                  </div>
                  <div className="investment-values">
                    <strong><Money value={a.balance} /></strong>
                    <small>{a.kind === 'investment' ? `${share(a.balance)}% dos investimentos` : 'disponível'}</small>
                  </div>
                </div>
              ))}
              {!inv.length && <EmptyState icon="chart" action={<button type="button" className="text-button" onClick={() => setModal({ type: 'account' })}>Cadastrar investimento</button>}>Nenhum investimento cadastrado ainda.</EmptyState>}
            </section>
            <section className="card section-card">
              <div className="card-head">
                <div><h2>Uma visão do todo</h2><p>A distribuição dos investimentos.</p></div>
                <button type="button" className="icon-button" onClick={() => setAnimations(!animations)} disabled={systemReducedMotion}
                  aria-label={animations ? 'Pausar animações' : 'Ativar animações'} title={systemReducedMotion ? 'Movimento reduzido pelo sistema' : undefined}>
                  <Icon name={animations ? 'pause' : 'play'} />
                </button>
              </div>
              <div className="donut-wrap" role="img" aria-label="Gráfico de distribuição dos investimentos">
                <div className={`donut ${animations ? '' : 'paused'}`} style={{ background: gradient }} />
                <div className="donut-center"><strong><Money value={totals.invested} /></strong><small>construídos a dois</small></div>
              </div>
              {inv.map((a, i) => (
                <div className="allocation-row" key={a.id}><span><i className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />{a.name}</span><b>{share(a.balance)}%</b></div>
              ))}
            </section>
          </div>
          <div className="notice">
            <Icon name="info" />
            <p>Os valores dos investimentos são registrados manualmente pelo casal: não há cotação em tempo real, compra de ativos nem conexão bancária. Saldo maior após um aporte não é rendimento — a variação registrada mostra só as atualizações de valor. O FGTS é acompanhado em Salários e não entra no disponível.</p>
          </div>
        </>
      )}
      {modal?.type === 'move' && <TransactionModal initialKind="transfer" onClose={() => setModal(null)} />}
      {modal?.type === 'account' && <AccountModal onClose={() => setModal(null)} />}
      {modal?.type === 'valuation' && <ValuationModal account={modal.account} onClose={() => setModal(null)} />}
      {modal?.type === 'history' && <HistoryModal account={modal.account} onClose={() => setModal(null)} />}
    </>
  );
}

interface AccountForm { name: string; kind: 'cash' | 'investment'; subtype: string; institution: string; indexer: string; liquidity: string; maturityDate: string; openingBalance: string; openingDate: string; person: string }

export function AccountModal({ onClose }: { onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, watch, setValue, formState: { errors } } = useForm<AccountForm>({
    defaultValues: { kind: 'investment', subtype: 'tesouro_selic', openingBalance: '0', openingDate: today, person: '', name: '', institution: '', indexer: '', liquidity: '', maturityDate: '' },
  });
  const kind = watch('kind');
  const m = useFinancialMutation((f: AccountForm, key) => api('POST', '/accounts', {
    name: f.name, kind: f.kind, subtype: f.subtype, institution: f.institution || null, indexer: f.indexer || null, liquidity: f.liquidity || null,
    maturityDate: f.maturityDate || null, openingBalance: parseUserMoney(f.openingBalance) ?? '0.00', openingDate: f.openingDate, createdByPersonId: f.person,
  }, { key }));
  const options = kind === 'cash' ? ['checking', 'savings', 'wallet', 'other_cash'] : ['tesouro_selic', 'cdb', 'tesouro_ipca', 'lci_lca', 'tesouro_prefixado', 'fundo', 'acoes', 'other_investment'];
  return (
    <Modal title="Mais um lugar para o dinheiro." description="O saldo inicial fica datado e registrado no histórico — não é receita." onClose={onClose}>
      <div className="type-choice" role="group" aria-label="Tipo de conta">
        {(['investment', 'cash'] as const).map((k) => (
          <button key={k} type="button" className={kind === k ? 'active' : ''} aria-pressed={kind === k} onClick={() => { setValue('kind', k); setValue('subtype', k === 'cash' ? 'checking' : 'tesouro_selic'); }}>
            {k === 'cash' ? 'Conta disponível' : 'Investimento'}
          </button>
        ))}
      </div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Conta cadastrada.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Nome" htmlFor="acc-name" error={errors.name?.message}><input id="acc-name" maxLength={60} {...register('name', { required: 'Dê um nome.' })} {...errProps('acc-name', errors.name?.message)} /></Field>
          <Field label="Tipo" htmlFor="acc-sub"><select id="acc-sub" {...register('subtype')}>{options.map((o) => <option key={o} value={o}>{SUBTYPE_LABEL[o]}</option>)}</select></Field>
          <Field label="Instituição / emissor" htmlFor="acc-inst"><input id="acc-inst" maxLength={80} {...register('institution')} /></Field>
          {kind === 'investment' && (
            <>
              <Field label="Indexador" htmlFor="acc-idx" hint="Ex.: Selic, CDI, IPCA + taxa"><input id="acc-idx" maxLength={40} {...register('indexer')} /></Field>
              <Field label="Liquidez" htmlFor="acc-liq" hint="Ex.: diária, D+1, no vencimento"><input id="acc-liq" maxLength={40} {...register('liquidity')} /></Field>
              <Field label="Vencimento (opcional)" htmlFor="acc-mat"><input id="acc-mat" type="date" {...register('maturityDate')} /></Field>
            </>
          )}
          <Field label="Saldo inicial (R$)" htmlFor="acc-open" error={errors.openingBalance?.message}>
            <input id="acc-open" inputMode="decimal" {...register('openingBalance', { validate: (v) => parseUserMoney(v || '0') !== null || 'Valor inválido.' })} />
          </Field>
          <Field label="Data do saldo inicial" htmlFor="acc-date" error={errors.openingDate?.message}><input id="acc-date" type="date" {...register('openingDate', { validate: (v) => isISODate(v) || 'Data inválida.' })} /></Field>
        </div>
        <FormFooter onCancel={onClose} label="Salvar conta" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function ValuationModal({ account, onClose }: { account: AccountDTO; onClose: () => void }) {
  const { today } = useHousehold();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, formState: { errors } } = useForm({ defaultValues: { value: '', date: today, note: '', person: '' } });
  const m = useFinancialMutation((f: { value: string; date: string; note: string; person: string }, key) =>
    api('POST', `/accounts/${account.id}/valuations`, { marketValue: parseUserMoney(f.value), date: f.date, note: f.note || null, createdByPersonId: f.person }, { key }));
  return (
    <Modal title="Atualizar o valor de mercado." description="Informe o valor atual da posição, conforme o extrato. A diferença fica registrada como reavaliação — não é salário nem entrada de caixa." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 20 }}><Icon name="chart" /><p><strong>{account.name}</strong><br />Valor acompanhado hoje: <Money value={account.balance} /></p></div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Valor atualizado. Histórico preservado.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está registrando.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Valor atual (R$)" htmlFor="val-v" error={errors.value?.message}><input id="val-v" inputMode="decimal" {...register('value', { validate: (v) => parseUserMoney(v) !== null || 'Informe o valor.' })} /></Field>
          <Field label="Data de referência" htmlFor="val-d" error={errors.date?.message}><input id="val-d" type="date" max={today} {...register('date', { validate: (v) => (isISODate(v) && v <= today) || 'Data inválida ou futura.' })} /></Field>
          <Field label="Observação (opcional)" htmlFor="val-n" full><input id="val-n" maxLength={140} placeholder="Ex.: extrato da corretora" {...register('note')} /></Field>
        </div>
        <FormFooter onCancel={onClose} label="Registrar valor" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function HistoryModal({ account, onClose }: { account: AccountDTO; onClose: () => void }) {
  const h = useAccountHistory(account.id);
  return (
    <Modal title={account.name} description="Aportes, resgates e atualizações de valor desta posição." onClose={onClose} large>
      {h.isLoading ? <LoadingState /> : h.isError ? <ErrorState error={h.error} onRetry={() => void h.refetch()} /> : (
        <ul className="history-list">
          {h.data!.map((t) => (
            <li key={t.id} className={t.status === 'reversed' ? 'reversed-row' : ''}>
              <span>{formatDate(t.date, 'full')} · {KIND_LABEL[t.kind]}{t.status === 'reversed' ? ' (estornado)' : ''}<br /><small>{t.description}</small></span>
              <b>{t.kind === 'valuation' && t.marketValue ? <>valor <Money value={t.marketValue} /></> : <Money value={t.amount} sign={t.counterAccountId === account.id || t.kind === 'opening_balance' ? '+' : '−'} />}</b>
            </li>
          ))}
          {!h.data!.length && <li>Sem movimentos.</li>}
        </ul>
      )}
    </Modal>
  );
}
