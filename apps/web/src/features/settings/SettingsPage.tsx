import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { UF } from '@elo/shared/schemas';
import { formatDate, isISODate } from '@elo/shared/dates';
import { api, ApiError, download } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { config } from '../../lib/env';
import { useAccounts, useCategories, useHolidays } from '../../hooks/queries';
import { useHousehold } from '../../app/household';
import { usePrefs } from '../../app/prefs';
import { useToast } from '../../app/toast';
import { signOut } from '../../app/auth';
import { PageHeading } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { ErrorState, Field, LoadingState, Money } from '../../components/ui';
import { AccountModal, SUBTYPE_LABEL } from '../wallet/WalletPage';

const TABS = [['couple', 'O casal'], ['prefs', 'Do seu jeito'], ['calendar', 'Calendário'], ['org', 'Categorias e contas'], ['access', 'Acesso'], ['data', 'Nossos dados']] as const;
type Tab = (typeof TABS)[number][0];

export function SettingsPage() {
  const [tab, setTab] = useState<Tab>('couple');
  return (
    <>
      <PageHeading title="Um espaço com a cara de vocês." subtitle="Duas pessoas. Uma conta. Os mesmos planos." month={false} />
      <div className="settings-tabs" role="tablist" aria-label="Seções de configuração">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div role="tabpanel">
        {tab === 'couple' && <CoupleTab />}
        {tab === 'prefs' && <PrefsTab />}
        {tab === 'calendar' && <CalendarTab />}
        {tab === 'org' && <OrgTab />}
        {tab === 'access' && <AccessTab />}
        {tab === 'data' && <DataTab />}
      </div>
    </>
  );
}

function useSave() {
  const qc = useQueryClient();
  const toast = useToast();
  return async (body: unknown, msg: string) => {
    await api('PATCH', '/household', body);
    await qc.invalidateQueries();
    toast(msg);
  };
}

function CoupleTab() {
  const { household, people, email } = useHousehold();
  const save = useSave();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    defaultValues: { p0: people[0]?.name ?? '', p1: people[1]?.name ?? '', name: household.name ?? '', city: household.city, state: household.state },
  });
  return (
    <div className="two-grid">
      <form className="card settings-profile" noValidate onSubmit={handleSubmit(async (f) => {
        setError(null);
        if (f.p0.trim().toLocaleLowerCase('pt-BR') === f.p1.trim().toLocaleLowerCase('pt-BR')) return setError('Escolha dois nomes diferentes para identificar os lançamentos.');
        try {
          await save({ name: f.name || null, city: f.city, state: f.state, people: [{ id: people[0]!.id, name: f.p0.trim() }, { id: people[1]!.id, name: f.p1.trim() }] }, 'Nosso espaço atualizado.');
        } catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
      })}>
        <h2>Quem faz parte deste elo?</h2>
        <p>O acesso é compartilhado. Em cada registro financeiro, vocês escolhem quem está incluindo. Renomear um perfil mantém todo o histórico.</p>
        <div className="two-grid" style={{ gap: 15 }}>
          <Field label="Pessoa 1" htmlFor="s-p0" error={errors.p0?.message}><input id="s-p0" maxLength={24} {...register('p0', { required: 'Informe o nome.' })} /></Field>
          <Field label="Pessoa 2" htmlFor="s-p1" error={errors.p1?.message}><input id="s-p1" maxLength={24} {...register('p1', { required: 'Informe o nome.' })} /></Field>
        </div>
        <Field label="Nome do casal (opcional)" htmlFor="s-name"><input id="s-name" maxLength={60} {...register('name')} /></Field>
        <div className="two-grid" style={{ gap: 15 }}>
          <Field label="Cidade" htmlFor="s-city" hint="Usada para lembrar de cadastrar feriados locais."><input id="s-city" maxLength={80} {...register('city', { required: 'Informe a cidade.' })} /></Field>
          <Field label="UF" htmlFor="s-uf"><select id="s-uf" {...register('state')}>{UF.map((u) => <option key={u}>{u}</option>)}</select></Field>
        </div>
        <button type="submit" className="button primary" style={{ marginTop: 24 }} disabled={isSubmitting}>Salvar nosso espaço</button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
      <section className="card settings-profile">
        <h2>A conta do casal</h2>
        <div className="settings-row"><div><strong>E-mail de acesso</strong><p>{email}</p></div></div>
        <div className="settings-row"><div><strong>Moeda</strong><p>Real brasileiro (BRL)</p></div></div>
        <div className="settings-row"><div><strong>Fuso horário</strong><p>{household.timezone.replace('_', ' ')} — usado para definir o "hoje" do casal.</p></div></div>
        <div className="settings-row"><div><strong>Início do acompanhamento</strong><p>{formatDate(household.startDate, 'full')}</p></div></div>
        <div className="notice" style={{ marginTop: 18 }}><Icon name="lock" /><p>"Pessoal" é uma classificação dos lançamentos, não privacidade: as duas pessoas usam o mesmo acesso e veem os mesmos registros.</p></div>
      </section>
    </div>
  );
}

function PrefsTab() {
  const { animations, hideValues, setAnimations, setHideValues, systemReducedMotion, theme, setTheme } = usePrefs();
  const { household } = useHousehold();
  const save = useSave();
  const p = household.preferences;
  return (
    <div className="two-grid">
      <section className="card settings-profile">
        <h2>Do seu jeito</h2>
        <div className="settings-row">
          <div><strong>Tema escuro</strong><p>Fundo escuro com letras de alto contraste. Desligado = tema claro.</p></div>
          <button type="button" className={`switch ${theme === 'dark' ? 'active' : ''}`} role="switch" aria-checked={theme === 'dark'} aria-label="Tema escuro" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
        </div>
        <div className="settings-row">
          <div><strong>Movimento e animações</strong><p>{systemReducedMotion ? 'O sistema pede movimento reduzido: as animações ficam desligadas.' : 'Carteira em 3D, gráficos e transições suaves.'}</p></div>
          <button type="button" className={`switch ${animations ? 'active' : ''}`} role="switch" aria-checked={animations} aria-label="Animações" disabled={systemReducedMotion} onClick={() => setAnimations(!animations)} />
        </div>
        <div className="settings-row">
          <div><strong>Privacidade dos valores</strong><p>Oculta os valores em cartões, tabelas, gráficos e detalhes.</p></div>
          <button type="button" className={`switch ${hideValues ? 'active' : ''}`} role="switch" aria-checked={hideValues} aria-label="Ocultar valores" onClick={() => setHideValues(!hideValues)} />
        </div>
      </section>
      <section className="card settings-profile">
        <h2>Para as orientações</h2>
        <p>Um formulário simples para personalizar as dicas. Não substitui a análise de perfil de investidor (suitability) feita pelas instituições.</p>
        <Field label="Como vocês lidam com oscilações?" htmlFor="s-risk">
          <select id="s-risk" defaultValue={p.riskTolerance ?? ''} onChange={(e) => void save({ preferences: { riskTolerance: e.target.value || null } }, 'Preferência salva.')}>
            <option value="">Prefiro não informar</option><option value="conservative">Preferimos estabilidade</option><option value="moderate">Aceitamos alguma oscilação</option><option value="bold">Aceitamos oscilações maiores</option>
          </select>
        </Field>
        <Field label="Meta da reserva de emergência (meses de gastos essenciais)" htmlFor="s-em" hint="Usada quando não há um plano de reserva cadastrado.">
          <select id="s-em" defaultValue={p.emergencyMonths ?? ''} onChange={(e) => void save({ preferences: { emergencyMonths: e.target.value ? Number(e.target.value) : null } }, 'Preferência salva.')}>
            <option value="">Não definida</option>{[3, 4, 6, 9, 12].map((n) => <option key={n} value={n}>{n} meses</option>)}
          </select>
        </Field>
      </section>
    </div>
  );
}

function CalendarTab() {
  const { today, household } = useHousehold();
  const year = Number(today.slice(0, 4));
  const [y, setY] = useState(year);
  const h = useHolidays(y);
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset } = useForm({ defaultValues: { date: '', name: '', scope: 'municipal' } });
  return (
    <div className="two-grid">
      <section className="card settings-profile">
        <h2>Feriados de {household.city}/{household.state}</h2>
        <p>Cadastre os feriados estaduais e municipais (e móveis aplicáveis, como Corpus Christi quando for lei local). Eles ajustam o 5º dia útil do salário. A origem fica registrada.</p>
        <form noValidate onSubmit={handleSubmit(async (f) => {
          setError(null);
          if (!isISODate(f.date) || !f.name.trim()) return setError('Informe data e nome do feriado.');
          try { await api('POST', '/holidays', f); reset(); await qc.invalidateQueries({ queryKey: ['holidays'] }); await qc.invalidateQueries({ queryKey: ['fin'] }); toast('Feriado cadastrado.'); }
          catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
        })}>
          <div className="form-grid">
            <Field label="Data" htmlFor="h-date"><input id="h-date" type="date" {...register('date')} /></Field>
            <Field label="Abrangência" htmlFor="h-scope"><select id="h-scope" {...register('scope')}><option value="municipal">Municipal</option><option value="state">Estadual</option><option value="other">Outro (ajuste justificado)</option></select></Field>
            <Field label="Nome / justificativa" htmlFor="h-name" full><input id="h-name" maxLength={80} placeholder="Ex.: Aniversário da cidade (lei municipal nº …)" {...register('name')} /></Field>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button primary" style={{ marginTop: 18 }}>Adicionar feriado</button>
        </form>
        <ul className="history-list" style={{ marginTop: 18 }}>
          {h.data?.local.map((x) => (
            <li key={x.id}><span>{formatDate(x.date, 'full')} · {x.name}<br /><small>{x.scope === 'state' ? 'Estadual' : x.scope === 'municipal' ? 'Municipal' : 'Outro'}</small></span>
              <button type="button" className="icon-button" aria-label={`Remover ${x.name}`} onClick={async () => { await api('DELETE', `/holidays/${x.id}`); await qc.invalidateQueries({ queryKey: ['holidays'] }); await qc.invalidateQueries({ queryKey: ['fin'] }); }}><Icon name="trash" /></button></li>
          ))}
          {h.data && !h.data.local.length && <li>Nenhum feriado local cadastrado.</li>}
        </ul>
      </section>
      <section className="card settings-profile">
        <div className="card-head" style={{ marginBottom: 6 }}>
          <div><h2>Feriados nacionais</h2></div>
          <select aria-label="Ano" value={y} onChange={(e) => setY(Number(e.target.value))} className="small-control">{[year - 1, year, year + 1].map((v) => <option key={v}>{v}</option>)}</select>
        </div>
        {h.isLoading ? <LoadingState /> : h.isError ? <ErrorState error={h.error} onRetry={() => void h.refetch()} /> : (
          <>
            <ul className="history-list">{h.data!.national.map((x) => <li key={x.date}><span>{formatDate(x.date, 'full')}</span><b>{x.name}</b></li>)}</ul>
            <p style={{ fontSize: 12, marginTop: 14 }}>{h.data!.national[0]?.source}</p>
          </>
        )}
      </section>
    </div>
  );
}

function OrgTab() {
  const cats = useCategories();
  const accounts = useAccounts(true);
  const qc = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset } = useForm({ defaultValues: { name: '', kind: 'expense', essential: false } });
  const patchCat = async (id: string, body: object) => { await api('PATCH', `/categories/${id}`, body); await qc.invalidateQueries({ queryKey: ['categories'] }); await qc.invalidateQueries({ queryKey: ['fin'] }); };
  return (
    <div className="two-grid">
      <section className="card settings-profile">
        <h2>Categorias</h2>
        <p>Marque as essenciais: elas alimentam a média de gastos essenciais usada nas orientações e na meta de reserva.</p>
        <form noValidate onSubmit={handleSubmit(async (f) => {
          setError(null);
          try { await api('POST', '/categories', { ...f, icon: 'coin' }); reset(); await qc.invalidateQueries({ queryKey: ['categories'] }); toast('Categoria criada.'); }
          catch (e) { setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.'); }
        })}>
          <div className="form-grid">
            <Field label="Nova categoria" htmlFor="c-name"><input id="c-name" maxLength={40} {...register('name', { required: true })} /></Field>
            <Field label="Tipo" htmlFor="c-kind"><select id="c-kind" {...register('kind')}><option value="expense">Despesa</option><option value="income">Receita</option></select></Field>
            <label className="checkbox field full"><input type="checkbox" {...register('essential')} /> Gasto essencial</label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button secondary" style={{ marginTop: 14 }}>Adicionar categoria</button>
        </form>
        <ul className="history-list" style={{ marginTop: 16 }}>
          {cats.data?.map((c) => (
            <li key={c.id} className={c.archived ? 'reversed-row' : ''}>
              <span><Icon name={c.icon} /> {c.name}<br /><small>{c.kind === 'income' ? 'Receita' : 'Despesa'}{c.essential ? ' · essencial' : ''}</small></span>
              <span className="row-actions">
                {c.kind === 'expense' && <button type="button" className="text-button" onClick={() => void patchCat(c.id, { essential: !c.essential })}>{c.essential ? 'Não essencial' : 'Essencial'}</button>}
                <button type="button" className="text-button" onClick={() => void patchCat(c.id, { archived: !c.archived })}>{c.archived ? 'Reativar' : 'Arquivar'}</button>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card settings-profile">
        <div className="card-head" style={{ marginBottom: 6 }}><div><h2>Contas e saldos iniciais</h2></div><button type="button" className="text-button" onClick={() => setAdding(true)}>Nova conta</button></div>
        <p>Cada conta tem um saldo inicial datado e rastreável. Para corrigir um saldo inicial, estorne-o em Lançamentos e registre outro.</p>
        <ul className="history-list">
          {accounts.data?.items.map((a) => (
            <li key={a.id} className={a.archived ? 'reversed-row' : ''}>
              <span>{a.name}<br /><small>{SUBTYPE_LABEL[a.subtype]}{a.archived ? ' · arquivada' : ''}</small></span>
              <span className="row-actions"><b><Money value={a.balance} /></b>
                <button type="button" className="text-button" onClick={async () => { await api('PATCH', `/accounts/${a.id}`, { archived: !a.archived }); await qc.invalidateQueries({ queryKey: ['fin'] }); }}>{a.archived ? 'Reativar' : 'Arquivar'}</button>
              </span>
            </li>
          ))}
        </ul>
      </section>
      {adding && <AccountModal onClose={() => setAdding(false)} />}
    </div>
  );
}

function AccessTab() {
  const toast = useToast();
  const { email } = useHousehold();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pw = useForm({ defaultValues: { password: '', confirm: '' } });
  const em = useForm({ defaultValues: { email: '' } });
  return (
    <div className="two-grid">
      <form className="card settings-profile" noValidate onSubmit={pw.handleSubmit(async (f) => {
        setMsg(null);
        if (f.password.length < 8 || !/\d/.test(f.password) || !/[A-Za-z]/.test(f.password)) return setMsg({ ok: false, text: 'Use pelo menos 8 caracteres, com letras e números.' });
        if (f.password !== f.confirm) return setMsg({ ok: false, text: 'As senhas não conferem.' });
        const { error } = await supabase.auth.updateUser({ password: f.password });
        if (error) return setMsg({ ok: false, text: 'Não foi possível alterar a senha. Entre novamente e tente outra vez.' });
        pw.reset(); toast('Senha alterada. Avisem um ao outro.');
      })}>
        <h2>Alterar a senha compartilhada</h2>
        <p>A senha é gerenciada pelo Supabase Auth — o Elo não armazena senhas.</p>
        <Field label="Nova senha" htmlFor="a-pw"><input id="a-pw" type="password" autoComplete="new-password" {...pw.register('password')} /></Field>
        <Field label="Confirme a nova senha" htmlFor="a-pw2"><input id="a-pw2" type="password" autoComplete="new-password" {...pw.register('confirm')} /></Field>
        <button type="submit" className="button primary" style={{ marginTop: 20 }}>Alterar senha</button>
        {msg && <p className={`auth-message ${msg.ok ? 'ok' : 'err'}`} role="alert">{msg.text}</p>}
      </form>
      <form className="card settings-profile" noValidate onSubmit={em.handleSubmit(async (f) => {
        const { error } = await supabase.auth.updateUser({ email: f.email }, { emailRedirectTo: `${config.appUrl}/auth/callback` });
        toast(error ? 'Não foi possível solicitar a troca de e-mail.' : 'Enviamos as confirmações para os dois endereços de e-mail.');
      })}>
        <h2>E-mail do casal</h2>
        <p>Atual: <strong>{email}</strong>. A troca só vale depois da confirmação enviada por e-mail.</p>
        <Field label="Novo e-mail" htmlFor="a-em"><input id="a-em" type="email" autoComplete="email" {...em.register('email', { required: true })} /></Field>
        <button type="submit" className="button secondary" style={{ marginTop: 20 }}>Solicitar troca</button>
        <div className="settings-row" style={{ marginTop: 22 }}><div><strong>Sair deste dispositivo</strong><p>O outro dispositivo continua conectado.</p></div><button type="button" className="button secondary" onClick={() => void signOut()}><Icon name="logout" />Sair</button></div>
      </form>
    </div>
  );
}

function DataTab() {
  const { today } = useHousehold();
  const toast = useToast();
  return (
    <div className="two-grid">
      <section className="card settings-profile">
        <h2>Exportar nossos dados</h2>
        <p>Um arquivo JSON com todos os registros do casal: contas, lançamentos, contas fixas, folhas, planos e feriados.</p>
        <button type="button" className="button primary" style={{ marginTop: 14 }} onClick={() => download('/exports/household.json', `Elo_Dados_${today}.json`).then(() => toast('Exportação pronta.'), () => toast('Não foi possível exportar agora.'))}><Icon name="download" />Exportar tudo (JSON)</button>
        <p style={{ marginTop: 18 }}>Para planilhas, use "Exportar CSV" em Lançamentos: respeita os filtros e abre direto no Excel.</p>
      </section>
      <section className="card settings-profile">
        <h2>Sobre o modo demonstração</h2>
        <p>A demonstração usa uma conta separada, criada apenas em ambientes de desenvolvimento e homologação. Ela nunca é misturada com os dados de vocês, e não existe botão que apague registros reais.</p>
      </section>
    </div>
  );
}
