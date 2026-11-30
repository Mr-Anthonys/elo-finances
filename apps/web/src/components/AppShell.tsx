import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { formatDate, monthShort } from '@elo/shared/dates';
import { useHousehold } from '../app/household';
import { signOut } from '../app/auth';
import { config } from '../lib/env';
import { useBills } from '../hooks/queries';
import { Brand } from './Brand';
import { Icon } from './Icon';
import { CoupleFilter, Duo, Modal, MonthPicker, Money } from './ui';
import { TransactionModal, type TxKind } from '../features/transactions/TransactionModal';
import { CardPurchaseModal } from '../features/cards/CardModals';

/* Menu agrupado por intenção (mais curto): "Nosso espaço" fica no rodapé/topo. */
interface NavItem { to: string; label: string; icon: string; end?: boolean }
export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  { label: 'DIA A DIA', items: [
    { to: '/', label: 'Visão geral', icon: 'grid', end: true },
    { to: '/lancamentos', label: 'Lançamentos', icon: 'list' },
    { to: '/contas-fixas', label: 'Contas a pagar', icon: 'calendar' },
  ] },
  { label: 'PATRIMÔNIO', items: [
    { to: '/carteira', label: 'Carteira e cartões', icon: 'wallet' },
    { to: '/planos', label: 'Nossos planos', icon: 'target' },
  ] },
  { label: 'RENDA E DICAS', items: [
    { to: '/salarios', label: 'Salários', icon: 'salary' },
    { to: '/insights', label: 'Insights & dicas', icon: 'spark' },
  ] },
];
const ALL: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), { to: '/nosso-espaco', label: 'Nosso espaço', icon: 'settings' }];

/* Mês e filtro de pessoa compartilhados entre as telas (como no protótipo). */
interface ViewState { month: string; setMonth: (m: string) => void; person: string | null; setPerson: (p: string | null) => void }
const ViewCtx = createContext<ViewState>(null as unknown as ViewState);
export const useView = () => useContext(ViewCtx);

type QuickAction = TxKind | 'card' | null;

const QUICK = [
  { id: 'expense', label: 'Despesa', hint: 'Pix, débito, dinheiro', icon: 'expense', tone: 'expense' },
  { id: 'card', label: 'Compra no cartão', hint: 'À vista ou parcelada', icon: 'wallet', tone: 'card' },
  { id: 'income', label: 'Receita', hint: 'Entrada na conta', icon: 'income', tone: 'income' },
  { id: 'bill', label: 'Pagar conta ou fatura', hint: 'Contas fixas e cartões', icon: 'calendar', tone: 'bill' },
  { id: 'transfer', label: 'Aporte ou transferência', hint: 'Entre contas e investimentos', icon: 'transfer', tone: '' },
] as const;

export function AppShell() {
  const { today, household, coupleLabel, people } = useHousehold();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState<string | null>(null);
  const [notices, setNotices] = useState(false);
  const [sheet, setSheet] = useState<null | 'more' | 'add'>(null);
  const [quick, setQuick] = useState<QuickAction>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const current = ALL.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)));
  const bills = useBills(today.slice(0, 7), null);
  const hasPending = (bills.data?.totals.counts.pending ?? 0) + (bills.data?.overdueFromPrevious.length ?? 0) > 0;

  useEffect(() => { setSheet(null); window.scrollTo({ top: 0 }); }, [location.pathname]);

  const runQuick = (id: string) => {
    setSheet(null);
    if (id === 'bill') navigate('/contas-fixas');
    else setQuick(id as QuickAction);
  };

  return (
    <ViewCtx.Provider value={{ month, setMonth, person, setPerson }}>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar" aria-label="Navegação">
        <NavLink className="brand" to="/" aria-label="Elo, visão geral"><Brand /></NavLink>
        <nav aria-label="Menu principal">
          {NAV_GROUPS.map((g) => (
            <div className="nav-group" key={g.label}>
              <div className="nav-label">{g.label}</div>
              {g.items.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end ?? false} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <Icon name={n.icon} />{n.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="side-bottom">
          <button type="button" onClick={() => navigate('/nosso-espaco')} aria-label="Nosso espaço: configurações do casal">
            <Duo />
            <span><span className="user-name">{people.map((p) => p.name).join(' & ')}</span><span className="user-caption">Nosso espaço</span></span>
          </button>
          <button type="button" className="icon-button" onClick={() => void signOut()} aria-label="Sair da conta do casal" title="Sair"><Icon name="logout" /></button>
        </div>
      </aside>

      <div className="shell">
        <header className="topbar">
          <div className="breadcrumb">
            <NavLink className="brand-mobile" to="/" aria-label="Elo, visão geral"><Brand /></NavLink>
            <Icon name="home" /><span>Nosso espaço</span><span style={{ opacity: 0.35 }}>/</span><span>{current?.label ?? 'Elo'}</span>
          </div>
          <div className="top-actions">
            {household?.isDemo && config.demoEnabled && <span className="demo-label"><span />modo demonstração</span>}
            <QuickAddMenu onPick={runQuick} />
            <button type="button" className="icon-button" onClick={() => setNotices(true)} aria-label={hasPending ? 'Ver avisos de vencimento (há pendências)' : 'Ver avisos de vencimento'}>
              <Icon name="bell" />{hasPending && <i className="notification-dot" />}
            </button>
            <button type="button" className="top-people" onClick={() => navigate('/nosso-espaco')} aria-label="Nosso espaço"><Duo /><span className="people-names">{coupleLabel}</span><Icon name="settings" /></button>
          </div>
        </header>
        <main id="conteudo" className="content page-enter" tabIndex={-1}>
          <Outlet />
          <footer className="footer">
            <span>Feito para a vida a dois. <Icon name="heart" /></span>
            <span><Icon name="lock" />Acesso compartilhado do casal · autoria declarada em cada registro</span>
          </footer>
        </main>
      </div>

      {/* Celular: barra inferior fixa */}
      <nav className="bottom-nav" aria-label="Navegação principal">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="grid" />Início</NavLink>
        <NavLink to="/lancamentos" className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="list" />Lançamentos</NavLink>
        <button type="button" className="fab" onClick={() => setSheet('add')} aria-label="Adicionar registro" aria-expanded={sheet === 'add'}><Icon name="plus" /></button>
        <NavLink to="/contas-fixas" className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="calendar" />Contas</NavLink>
        <button type="button" onClick={() => setSheet('more')} aria-expanded={sheet === 'more'}><Icon name="menu" />Mais</button>
      </nav>

      {sheet && (
        <Sheet title={sheet === 'add' ? 'O que vocês querem registrar?' : 'Mais opções'} onClose={() => setSheet(null)}>
          {sheet === 'add' ? (
            QUICK.map((q) => (
              <button type="button" key={q.id} onClick={() => runQuick(q.id)}>
                <span className={`quick-icon ${q.tone}`}><Icon name={q.icon} /></span>
                <span>{q.label}<small>{q.hint}</small></span>
              </button>
            ))
          ) : (
            ALL.filter((n) => !['/', '/lancamentos', '/contas-fixas'].includes(n.to)).map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? 'active' : '')}><span className="quick-icon"><Icon name={n.icon} /></span>{n.label}</NavLink>
            )).concat(
              <button type="button" key="logout" onClick={() => void signOut()}><span className="quick-icon"><Icon name="logout" /></span>Sair</button>,
            )
          )}
        </Sheet>
      )}

      {(quick === 'expense' || quick === 'income' || quick === 'transfer') && <TransactionModal initialKind={quick} onClose={() => setQuick(null)} defaultDate={month === today.slice(0, 7) ? today : `${month}-01`} />}
      {quick === 'card' && <CardPurchaseModal onClose={() => setQuick(null)} />}

      {notices && (
        <Modal title="Nossos lembretes." description="Um cuidado a mais com os compromissos do mês." onClose={() => setNotices(false)}>
          {[...(bills.data?.overdueFromPrevious ?? []), ...(bills.data?.items.filter((o) => o.status === 'pending') ?? [])].map((o) => (
            <div className="bill-row" key={o.id}>
              <div className="bill-date"><b>{o.dueDate.slice(8)}</b><small>{monthShort(o.dueDate)}</small></div>
              <div className="bill-info"><strong>{o.description}</strong><small>Vencimento em {formatDate(o.dueDate, 'full')}</small></div>
              <div className="bill-amount"><Money value={o.expectedAmount} /></div>
            </div>
          ))}
          {!hasPending && <div className="empty">Tudo em dia neste mês.</div>}
          <div className="notice" style={{ marginTop: 20 }}><Icon name="bell" /><p>Lembretes calculados dentro do aplicativo. Não há envio automático de e-mail ou notificações externas.</p></div>
          <div className="form-footer"><button type="button" className="button primary" onClick={() => { setNotices(false); navigate('/contas-fixas'); }}>Ver contas a pagar</button></div>
        </Modal>
      )}
    </ViewCtx.Provider>
  );
}

/** Botão "+ Adicionar" (desktop) com menu acessível por teclado. */
function QuickAddMenu({ onPick }: { onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.querySelector<HTMLButtonElement>('.quick-menu button')?.focus();
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector<HTMLButtonElement>('button')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.quick-menu button') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="quick-add" ref={ref}>
      <button type="button" className="button primary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Icon name="plus" />Adicionar</button>
      {open && (
        <div className="quick-menu" role="menu" aria-label="Adicionar">
          {QUICK.map((q) => (
            <button type="button" role="menuitem" key={q.id} onClick={() => { setOpen(false); onPick(q.id); }}>
              <span className={`quick-icon ${q.tone}`}><Icon name={q.icon} /></span>
              <span>{q.label}<small>{q.hint}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" aria-hidden="true" />
        <h2>{title}</h2>
        <div className="sheet-list">{children}</div>
      </section>
    </div>
  );
}

/** Cabeçalho de página no padrão do protótipo. */
export function PageHeading({ title, subtitle, eyebrow, month = true, action, people = false }: {
  title: string; subtitle: string; eyebrow?: ReactNode; month?: boolean; action?: ReactNode; people?: boolean;
}) {
  const v = useView();
  return (
    <>
      <div className="page-heading">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h1>{title}</h1>
          <p className="subtitle">{subtitle}</p>
        </div>
        <div className="heading-actions">
          {month && <MonthPicker value={v.month} onChange={v.setMonth} />}
          {action}
        </div>
      </div>
      {people && (
        <div className="context-line">
          <CoupleFilter value={v.person} onChange={v.setPerson} />
          <span className="context-caption"><Icon name="lock" />Filtra por quem incluiu. O saldo do casal é sempre total.</span>
        </div>
      )}
    </>
  );
}
