import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import type { PayrollDTO, PayrollLineDTO, SalaryContractDTO } from '@elo/shared/types';
import { parseUserMoney } from '@elo/shared/money';
import { addMonths, formatDate, isISODate, monthLabel } from '@elo/shared/dates';
import { api, ApiError } from '../../lib/api';
import { useAccounts, useContracts, useFinancialMutation, usePayrolls } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { useToast } from '../../app/toast';
import { PageHeading, useView } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { Avatar, ErrorState, Field, FormFooter, LoadingState, Modal, Money, PersonChoice } from '../../components/ui';

interface Preview {
  contract: SalaryContractDTO | null;
  expectedPayDate: string;
  defaultDueDate: string;
  ruleDate: string;
  calendar: { source: string; localHolidays: string[]; state: string; city: string };
  result: { status: 'ok' | 'needs_manual'; totalEarnings: string; inss: string | null; irrf: string | null; totalDeductions: string | null; net: string | null; fgts: string; lines: PayrollLineDTO[]; warnings: string[]; tables: { inss: string | null; irrf: string | null } };
}

const usePreview = (personId: string, competence: string, enabled: boolean) =>
  useQuery({ queryKey: ['fin', 'payroll-preview', personId, competence], queryFn: () => api<Preview>('POST', '/payrolls/preview', { personId, competence }), enabled, retry: false });

export function SalaryPage() {
  const { month } = useView();
  const { people } = useHousehold();
  const contracts = useContracts();
  const payrolls = usePayrolls(addMonths(month, -11), month);
  return (
    <>
      <PageHeading title="Do bruto ao que importa." subtitle="O que entra, os descontos e a data prevista de pagamento — competência por competência." />
      <p className="subtitle" style={{ margin: '-8px 0 18px' }}>Competência selecionada: <strong>{monthLabel(month)}</strong>. O salário dessa competência costuma ser pago no mês seguinte.</p>
      {contracts.isLoading || payrolls.isLoading ? <LoadingState /> : contracts.isError ? <ErrorState error={contracts.error} onRetry={() => void contracts.refetch()} /> : (
        <div className="two-grid section-gap">
          {people.map((p) => (
            <PersonSalary key={p.id} personId={p.id} competence={month}
              contract={contracts.data!.find((c) => c.personId === p.id) ?? null}
              payroll={payrolls.data?.find((x) => x.personId === p.id && x.competence === month) ?? null}
              history={payrolls.data?.filter((x) => x.personId === p.id) ?? []} />
          ))}
        </div>
      )}
      <div className="notice">
        <Icon name="info" />
        <p>
          Prazo padrão: até o 5º dia útil do mês seguinte à competência — para salário, o sábado conta; domingos e feriados aplicáveis são excluídos.
          Feriados nacionais são calculados automaticamente (Carnaval e Corpus Christi são pontos facultativos e não entram); cadastre os feriados estaduais e municipais em Nosso espaço.
          INSS e IRRF são <strong>estimativas</strong> pelas tabelas oficiais vigentes — confiram sempre o holerite. Sem tabela validada para o período, pedimos os valores do holerite.
          O FGTS é um depósito do empregador: não é desconto, não reduz o líquido e não entra no dinheiro disponível.
          <br /><strong>Adiantamento salarial ainda não é suportado.</strong> Para não contar a renda duas vezes, não registre o adiantamento como receita avulsa: registre o recebimento desta folha.
        </p>
      </div>
    </>
  );
}

function PersonSalary({ personId, competence, contract, payroll, history }: { personId: string; competence: string; contract: SalaryContractDTO | null; payroll: PayrollDTO | null; history: PayrollDTO[] }) {
  const { personName } = useHousehold();
  const [modal, setModal] = useState<null | 'contract' | 'payroll' | 'receive' | 'history'>(null);
  const preview = usePreview(personId, competence, !!contract && !payroll);
  const lines = payroll?.lines ?? preview.data?.result.lines ?? [];
  const net = payroll?.net ?? preview.data?.result.net ?? null;
  const fgts = payroll?.fgts ?? preview.data?.result.fgts ?? null;
  const expected = payroll?.expectedPayDate ?? preview.data?.expectedPayDate;
  const statusLabel = payroll ? (payroll.status === 'received' ? 'Recebido' : 'Folha salva · a receber') : 'Prévia (ainda não salva)';

  return (
    <section className="card section-card">
      <div className="salary-head">
        <Avatar personId={personId} />
        <div><h2>{personName(personId)}</h2><small>{contract ? `${contract.kind === 'clt' ? 'CLT mensal' : 'Outra renda'}${contract.mode === 'manual' ? ' · valores do holerite' : ' · cálculo estimado'} · ${statusLabel}` : 'Salário ainda não configurado'}</small></div>
        <button type="button" className="icon-button" onClick={() => setModal('contract')} aria-label={`Configurar salário de ${personName(personId)}`}><Icon name="edit" /></button>
      </div>
      {!contract ? (
        <div className="state-box"><Icon name="salary" />Configure o salário para ver descontos, líquido e data prevista.<button type="button" className="button quiet" onClick={() => setModal('contract')}>Configurar salário</button></div>
      ) : preview.isLoading && !payroll ? <LoadingState /> : (
        <>
          <div className="salary-lines">
            {lines.filter((l) => l.kind === 'earning').map((l) => <div key={l.code} className={`salary-line ${l.code === 'gross' ? 'gross' : ''}`}><span>{l.label}</span><b><Money value={l.amount} /></b></div>)}
            {lines.filter((l) => l.kind === 'deduction').map((l) => <div key={l.code} className="salary-line"><span>{l.label}{l.source === 'manual' ? ' (holerite)' : l.source === 'calc' ? ' (estimado)' : ''}</span><b><Money value={l.amount} sign="−" /></b></div>)}
          </div>
          {(preview.data?.result.warnings.length ?? 0) > 0 && !payroll && <p className="why" role="note">{preview.data!.result.warnings.join(' ')}</p>}
          <div className="salary-net"><span>{payroll?.status === 'received' ? 'Líquido recebido' : 'Líquido a receber'}</span><b>{net ? <Money value={payroll?.receivedAmount ?? net} /> : 'informe o holerite'}</b></div>
          {fgts && Number(fgts) > 0 && (
            <div className="fgts"><Icon name="shield" /> <strong>FGTS: <Money value={fgts} /> ({contract.fgtsRate === '0.02' ? '2%' : '8%'})</strong><br />Depósito do empregador. Não reduz o salário líquido nem entra no saldo disponível.</div>
          )}
          <div className="pay-date"><Icon name="calendar" />
            <span>Competência {competence.slice(5)}/{competence.slice(0, 4)} · previsão {expected ? formatDate(expected, 'full') : '—'}{payroll?.payDateReason ? ` (ajustada: ${payroll.payDateReason})` : ''}
              {payroll?.effectivePayDate && <> · recebido em {formatDate(payroll.effectivePayDate, 'full')}</>}</span>
          </div>
          <div className="row-actions" style={{ marginTop: 18, width: '100%', gap: 8, justifyContent: 'stretch', flexWrap: 'wrap' }}>
            {payroll?.status !== 'received' && <button type="button" className="button secondary" style={{ flex: 1 }} onClick={() => setModal('payroll')}><Icon name="salary" />{payroll ? 'Revisar folha' : 'Salvar folha'}</button>}
            {payroll?.status === 'saved' && <button type="button" className="button primary" style={{ flex: 1 }} onClick={() => setModal('receive')}><Icon name="check" />Registrar recebimento</button>}
            {history.length > 0 && <button type="button" className="text-button" onClick={() => setModal('history')}>Histórico de folhas</button>}
          </div>
        </>
      )}
      {modal === 'contract' && <ContractModal personId={personId} contract={contract} onClose={() => setModal(null)} />}
      {modal === 'payroll' && <PayrollModal personId={personId} competence={competence} onClose={() => setModal(null)} />}
      {modal === 'receive' && payroll && <ReceiveModal payroll={payroll} contract={contract} onClose={() => setModal(null)} />}
      {modal === 'history' && (
        <Modal title={`Folhas de ${personName(personId)}`} description="Cada folha é um retrato da competência: mudar o salário não altera folhas nem recebimentos anteriores." onClose={() => setModal(null)}>
          <ul className="history-list">{history.map((h) => <li key={h.id}><span>{monthLabel(h.competence)}<br /><small>{h.status === 'received' ? `recebido em ${formatDate(h.effectivePayDate!, 'full')}` : `previsto ${formatDate(h.expectedPayDate, 'full')}`}</small></span><b><Money value={h.receivedAmount ?? h.net} /></b></li>)}</ul>
        </Modal>
      )}
    </section>
  );
}

interface ContractForm {
  kind: 'clt' | 'other'; gross: string; healthPlan: string; transportVoucher: string; dependents: string; fgtsRate: '0.08' | '0.02' | '0';
  payRule: 'fifth_business_day' | 'fixed_day'; payDay: string; mode: 'auto' | 'manual'; accountId: string; person: string;
  earnings: Array<{ description: string; amount: string }>; otherDeductions: Array<{ description: string; amount: string }>;
}
const money = (v: string) => parseUserMoney(v || '0') ?? '0.00';
const validMoney = (v: string) => parseUserMoney(v || '0') !== null || 'Valor inválido.';

function ContractModal({ personId, contract, onClose }: { personId: string; contract: SalaryContractDTO | null; onClose: () => void }) {
  const { personName } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const c = contract;
  const { register, handleSubmit, control, watch, formState: { errors } } = useForm<ContractForm>({
    defaultValues: {
      kind: c?.kind ?? 'clt', gross: c?.gross.replace('.', ',') ?? '', healthPlan: c?.healthPlan.replace('.', ',') ?? '0', transportVoucher: c?.transportVoucher.replace('.', ',') ?? '0',
      dependents: String(c?.dependents ?? 0), fgtsRate: c?.fgtsRate ?? '0.08', payRule: c?.payRule ?? 'fifth_business_day', payDay: String(c?.payDay ?? ''), mode: c?.mode ?? 'auto',
      accountId: c?.accountId ?? '', person: '',
      earnings: c?.earnings.map((e) => ({ description: e.description, amount: e.amount.replace('.', ',') })) ?? [],
      otherDeductions: c?.otherDeductions.map((e) => ({ description: e.description, amount: e.amount.replace('.', ',') })) ?? [],
    },
  });
  const earnings = useFieldArray({ control, name: 'earnings' });
  const others = useFieldArray({ control, name: 'otherDeductions' });
  const kind = watch('kind');
  const m = useFinancialMutation((f: ContractForm, key) => api('POST', '/salary-contracts', {
    personId, kind: f.kind, gross: money(f.gross), healthPlan: money(f.healthPlan), transportVoucher: money(f.transportVoucher), dependents: Number(f.dependents || 0),
    fgtsRate: f.kind === 'clt' ? f.fgtsRate : '0', payRule: f.payRule, payDay: f.payRule === 'fixed_day' ? Number(f.payDay) : null, mode: f.mode, accountId: f.accountId || null,
    earnings: f.earnings.map((e) => ({ description: e.description, amount: money(e.amount) })),
    otherDeductions: f.otherDeductions.map((e) => ({ description: e.description, amount: money(e.amount) })),
    createdByPersonId: f.person,
  }, { key }));
  return (
    <Modal large title={`O salário de ${personName(personId)}.`} description="Configuração usada nas próximas folhas. Folhas salvas e recebimentos anteriores não mudam." onClose={onClose}>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Salário atualizado. O histórico foi preservado.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está registrando.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Tipo de renda" htmlFor="c-kind" hint={kind === 'other' ? 'Sem regras CLT: informe os descontos efetivos.' : undefined}><select id="c-kind" {...register('kind')}><option value="clt">CLT mensal</option><option value="other">Outra renda (PJ, autônomo…)</option></select></Field>
          <Field label="Salário bruto (R$)" htmlFor="c-gross" error={errors.gross?.message}><input id="c-gross" inputMode="decimal" {...register('gross', { validate: (v) => (parseUserMoney(v) !== null) || 'Informe o salário bruto.' })} /></Field>
          <div className="form-section-title">Adicionais e proventos</div>
          <div className="line-items">
            {earnings.fields.map((f, i) => (
              <div className="line-item" key={f.id}>
                <Field label="Descrição" htmlFor={`e-${i}-d`}><input id={`e-${i}-d`} {...register(`earnings.${i}.description`, { required: true })} placeholder="Ex.: hora extra" /></Field>
                <Field label="Valor" htmlFor={`e-${i}-a`}><input id={`e-${i}-a`} inputMode="decimal" {...register(`earnings.${i}.amount`, { validate: validMoney })} /></Field>
                <button type="button" className="icon-button" onClick={() => earnings.remove(i)} aria-label="Remover provento"><Icon name="trash" /></button>
              </div>
            ))}
            <button type="button" className="text-button" style={{ alignSelf: 'flex-start' }} onClick={() => earnings.append({ description: '', amount: '' })}>+ Adicionar provento</button>
          </div>
          <div className="form-section-title">Descontos do empregado</div>
          <Field label="Convênio médico (R$)" htmlFor="c-health"><input id="c-health" inputMode="decimal" {...register('healthPlan', { validate: validMoney })} /></Field>
          <Field label="Vale-transporte (R$)" htmlFor="c-vt"><input id="c-vt" inputMode="decimal" {...register('transportVoucher', { validate: validMoney })} /></Field>
          <div className="line-items">
            {others.fields.map((f, i) => (
              <div className="line-item" key={f.id}>
                <Field label="Outro desconto" htmlFor={`o-${i}-d`}><input id={`o-${i}-d`} {...register(`otherDeductions.${i}.description`, { required: true })} placeholder="Ex.: pensão, empréstimo consignado" /></Field>
                <Field label="Valor" htmlFor={`o-${i}-a`}><input id={`o-${i}-a`} inputMode="decimal" {...register(`otherDeductions.${i}.amount`, { validate: validMoney })} /></Field>
                <button type="button" className="icon-button" onClick={() => others.remove(i)} aria-label="Remover desconto"><Icon name="trash" /></button>
              </div>
            ))}
            <button type="button" className="text-button" style={{ alignSelf: 'flex-start' }} onClick={() => others.append({ description: '', amount: '' })}>+ Adicionar desconto</button>
          </div>
          {kind === 'clt' && (
            <>
              <Field label="INSS e IRRF" htmlFor="c-mode" hint="Estimativa usa as tabelas oficiais vigentes; holerite usa os valores informados a cada folha.">
                <select id="c-mode" {...register('mode')}><option value="auto">Estimar pelas tabelas oficiais</option><option value="manual">Informar do holerite</option></select>
              </Field>
              <Field label="Dependentes (IRRF)" htmlFor="c-dep"><input id="c-dep" type="number" min={0} max={20} {...register('dependents')} /></Field>
              <Field label="FGTS — depósito do empregador" htmlFor="c-fgts" full hint="Informativo: não é descontado do salário."><select id="c-fgts" {...register('fgtsRate')}><option value="0.08">8% · regra geral</option><option value="0.02">2% · jovem aprendiz</option><option value="0">Sem FGTS</option></select></Field>
            </>
          )}
          <Field label="Data de pagamento" htmlFor="c-rule"><select id="c-rule" {...register('payRule')}><option value="fifth_business_day">Até o 5º dia útil do mês seguinte</option><option value="fixed_day">Dia fixo do contrato (mês seguinte)</option></select></Field>
          {watch('payRule') === 'fixed_day' && <Field label="Dia do pagamento" htmlFor="c-day"><input id="c-day" type="number" min={1} max={31} {...register('payDay', { validate: (v) => (Number(v) >= 1 && Number(v) <= 31) || 'Dia entre 1 e 31.' })} /></Field>}
          <Field label="Conta onde o salário cai" htmlFor="c-acc"><select id="c-acc" {...register('accountId')}><option value="">Escolher no recebimento</option>{accounts.data?.items.filter((a) => a.kind === 'cash').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <FormFooter onCancel={onClose} label="Salvar salário" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}

function PayrollModal({ personId, competence, onClose }: { personId: string; competence: string; onClose: () => void }) {
  const toast = useToast();
  const [overrides, setOverrides] = useState<{ manualInss?: string; manualIrrf?: string; mode?: 'auto' | 'manual' }>({});
  const [inss, setInss] = useState('');
  const [irrf, setIrrf] = useState('');
  const [payDate, setPayDate] = useState('');
  const [payReason, setPayReason] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState('');
  const body = { personId, competence, overrides, expectedPayDate: payDate || null };
  const preview = useQuery({ queryKey: ['payroll-modal', body], queryFn: () => api<Preview>('POST', '/payrolls/preview', body), retry: false, placeholderData: keepPreviousData });
  const r = preview.data?.result;
  const manual = overrides.mode === 'manual' || preview.data?.contract?.mode === 'manual' || r?.status === 'needs_manual';
  const m = useFinancialMutation((_: null, key) => api('POST', '/payrolls', { ...body, payDateReason: payReason || null, adjustmentReason: adjReason || null, createdByPersonId: person }, { key }));
  const applyManual = () => setOverrides({ ...overrides, manualInss: parseUserMoney(inss) ?? undefined, manualIrrf: parseUserMoney(irrf) ?? undefined, ...(preview.data?.contract?.mode === 'manual' || overrides.mode === 'manual' ? { mode: 'manual' } : {}) });

  return (
    <Modal large title={`Folha de ${monthLabel(competence)}.`} description="Ao salvar, guardamos um retrato desta competência: proventos, descontos, parâmetros e líquido. Salvar não gera entrada de caixa." onClose={onClose}>
      {preview.isLoading ? <LoadingState /> : preview.isError ? <ErrorState error={preview.error} onRetry={() => void preview.refetch()} /> : r && (
        <>
          <div className="salary-lines">
            {r.lines.filter((l) => l.kind !== 'info').map((l) => <div key={l.code} className={`salary-line ${l.code === 'gross' ? 'gross' : ''}`}><span>{l.label}{l.source === 'calc' ? ' (estimado)' : l.source === 'manual' ? ' (holerite)' : ''}</span><b><Money value={l.amount} sign={l.kind === 'deduction' ? '−' : undefined} /></b></div>)}
          </div>
          {r.warnings.length > 0 && <p className="why" role="note">{r.warnings.join(' ')}</p>}
          {r.tables.inss && <p className="subtitle" style={{ fontSize: 12 }}>Tabelas usadas: {r.tables.inss}{r.tables.irrf ? `, ${r.tables.irrf}` : ''} (IRRF pelo mês do pagamento).</p>}
          <form noValidate onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (!person) return setError('Escolha quem está registrando a folha.');
            if (r.status !== 'ok') return setError('Informe INSS e IRRF do holerite.');
            if (payDate && !payReason) return setError('Explique o ajuste da data prevista.');
            if (manual && !adjReason) return setError('Informe a origem dos valores do holerite.');
            try { await m.mutateAsync(null); toast('Folha salva. Registre o recebimento quando o salário cair.'); onClose(); }
            catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
          }}>
            <div className="form-grid" style={{ marginTop: 14 }}>
              {!manual && <label className="checkbox field full"><input type="checkbox" onChange={(e) => setOverrides({ ...overrides, mode: e.target.checked ? 'manual' : undefined })} /> Usar os valores do holerite em vez da estimativa</label>}
              {manual && (
                <>
                  <Field label="INSS do holerite (R$)" htmlFor="pm-inss"><input id="pm-inss" inputMode="decimal" value={inss} onChange={(e) => setInss(e.target.value)} onBlur={applyManual} /></Field>
                  <Field label="IRRF do holerite (R$)" htmlFor="pm-irrf"><input id="pm-irrf" inputMode="decimal" value={irrf} onChange={(e) => setIrrf(e.target.value)} onBlur={applyManual} /></Field>
                  <Field label="Origem dos valores" htmlFor="pm-adj" full hint="Fica registrado na auditoria. Ex.: holerite de novembro."><input id="pm-adj" maxLength={140} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} /></Field>
                </>
              )}
              <Field label="Data prevista do pagamento" htmlFor="pm-date" hint={`Pela regra: ${formatDate(preview.data!.ruleDate, 'full')} (limite legal ${formatDate(preview.data!.defaultDueDate, 'full')}).`}>
                <input id="pm-date" type="date" value={payDate || preview.data!.expectedPayDate} onChange={(e) => setPayDate(e.target.value === preview.data!.ruleDate ? '' : e.target.value)} />
              </Field>
              {payDate && <Field label="Motivo do ajuste da data" htmlFor="pm-why"><input id="pm-why" maxLength={140} value={payReason} onChange={(e) => setPayReason(e.target.value)} placeholder="Ex.: empresa paga antecipado" /></Field>}
              <PersonChoice value={person} onChange={setPerson} />
            </div>
            <div className="preview-net"><span>Líquido previsto</span><strong>{r.net ? <Money value={r.net} /> : 'informe INSS e IRRF'}</strong></div>
            <FormFooter onCancel={onClose} label="Salvar folha" pending={m.isPending} error={error} />
          </form>
        </>
      )}
    </Modal>
  );
}

function ReceiveModal({ payroll, contract, onClose }: { payroll: PayrollDTO; contract: SalaryContractDTO | null; onClose: () => void }) {
  const { today, personName } = useHousehold();
  const toast = useToast();
  const accounts = useAccounts();
  const [error, setError] = useState<string | null>(null);
  const cash = accounts.data?.items.filter((a) => a.kind === 'cash') ?? [];
  const { register, handleSubmit, control, formState: { errors } } = useForm({ defaultValues: { date: today, amount: payroll.net.replace('.', ','), accountId: contract?.accountId ?? '', person: '' } });
  const m = useFinancialMutation((f: { date: string; amount: string; accountId: string; person: string }, key) =>
    api('POST', `/payrolls/${payroll.id}/receive`, { date: f.date, amount: parseUserMoney(f.amount), accountId: f.accountId || cash[0]?.id, createdByPersonId: f.person }, { key }));
  return (
    <Modal title="O salário chegou." description="Gera UMA receita no mês da data efetiva do recebimento, vinculada a esta folha." onClose={onClose}>
      <div className="notice" style={{ marginBottom: 20 }}><Icon name="salary" /><p><strong>{personName(payroll.personId)} · competência {payroll.competence.slice(5)}/{payroll.competence.slice(0, 4)}</strong><br />Líquido da folha: <Money value={payroll.net} /> · previsto para {formatDate(payroll.expectedPayDate, 'full')}</p></div>
      <form noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        try { await m.mutateAsync(f); toast('Salário registrado nas receitas.'); onClose(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível registrar.'); }
      })}>
        <div className="form-grid">
          <Controller name="person" control={control} rules={{ required: 'Escolha quem está incluindo o recebimento.' }} render={({ field }) => <PersonChoice value={field.value} onChange={field.onChange} error={errors.person?.message} />} />
          <Field label="Data efetiva do recebimento" htmlFor="rc-date" error={errors.date?.message} hint="Recebimento antecipado é permitido."><input id="rc-date" type="date" {...register('date', { validate: (v) => isISODate(v) || 'Data inválida.' })} /></Field>
          <Field label="Valor recebido (R$)" htmlFor="rc-amt" error={errors.amount?.message}><input id="rc-amt" inputMode="decimal" {...register('amount', { validate: (v) => (parseUserMoney(v) !== null && Number(parseUserMoney(v)) > 0) || 'Informe o valor.' })} /></Field>
          <Field label="Conta" htmlFor="rc-acc" full><select id="rc-acc" {...register('accountId')}>{cash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <FormFooter onCancel={onClose} label="Registrar recebimento" pending={m.isPending} error={error} />
      </form>
    </Modal>
  );
}
