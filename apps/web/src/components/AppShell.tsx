import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { formatDate, monthShort } from '@elo/shared/dates';
import { useHousehold } from '../app/household';
import { signOut } from '../app/auth';
import { config } from '../lib/env';
import { useBills } from '../hooks/queries';
import { Brand } from './Brand';
import { Icon } from './Icon';
import { CoupleFilter, Duo, Modal, MonthPicker, Money } from './ui';

export const NAV = [
  { to: '/', label: 'Visão geral', icon: 'grid', end: true },
  { to: '/lancamentos', label: 'Lançamentos', icon: 'list' },
  { to: '/carteira', label: 'Nossa carteira', icon: 'wallet' },
  { to: '/contas-fixas', label: 'Contas fixas', icon: 'calendar' },
  { to: '/salarios', label: 'Salários', icon: 'salary' },
  { to: '/planos', label: 'Nossos planos', icon: 'target' },
] as const;

/* Mês e filtro de pessoa compartilhados entre as telas (como no protótipo). */
interface ViewState { month: string; setMonth: (m: string) => void; person: string | null; setPerson: (p: string | null) => void }
const ViewCtx = createContext<ViewState>(null as unknown as ViewState);
export const useView = () => useContext(ViewCtx);

export function AppShell() {
  const { today, household, coupleLabel, people } = useHousehold();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notices, setNotices] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const current = [...NAV, { to: '/insights', label: 'Insights & dicas' }, { to: '/nosso-espaco', label: 'Nosso espaço' }]
    .find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)));
  const bills = useBills(today.slice(0, 7), null);
  const hasPending = (bills.data?.totals.counts.pending ?? 0) + (bills.data?.overdueFromPrevious.length ?? 0) > 0;

  useEffect(() => { setMenuOpen(false); window.scrollTo({ top: 0 }); }, [location.pathname]);
  useEffect(() => { document.body.classList.toggle('menu-open', menuOpen); }, [menuOpen]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);

  const navItem = (n: { to: string; label: string; icon: string; end?: boolean }, badge?: ReactNode) => (
    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
      <Icon name={n.icon} />{n.label}{badge}
    </NavLink>
  );

  return (
    <ViewCtx.Provider value={{ month, setMonth, person, setPerson }}>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <div className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <aside className="sidebar" aria-label="Navegação">
        <NavLink className="brand" to="/" aria-label="Elo, visão geral"><Brand /></NavLink>
        <div className="nav-label">NOSSO DINHEIRO</div>
        <nav aria-label="Menu principal">
          {NAV.map((n) => navItem(n))}
          <div className="nav-divider" />
          {navItem({ to: '/insights', label: 'Insights & dicas', icon: 'spark' })}
          {navItem({ to: '/nosso-espaco', label: 'Nosso espaço', icon: 'settings' })}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-note">
          <div className="note-orbit"><Icon name="infinity" /></div>
          <p>Dois caminhos.<br />Um futuro em comum.</p>
          <small>O próximo sonho começa<br />com um plano de vocês.</small>
          <button type="button" onClick={() => navigate('/planos')}>Cuidar dos nossos planos</button>
        </div>
        <div className="side-bottom">
          <button type="button" onClick={() => navigate('/nosso-espaco')}>
            <Duo />
            <span><span className="user-name">{people.map((p) => p.name).join(' & ')}</span><span className="user-caption">Conta do casal</span></span>
          </button>
          <button type="button" className="icon-button" onClick={() => void signOut()} aria-label="Sair da conta do casal" title="Sair"><Icon name="logout" /></button>
        </div>
      </aside>
      <div className="shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button type="button" className="mobile-menu icon-button" onClick={() => setMenuOpen(true)} aria-label="Abrir menu" aria-expanded={menuOpen}><Icon name="menu" /></button>
            <Icon name="home" /><span>Nosso espaço</span><span style={{ opacity: 0.35 }}>/</span><span>{current?.label ?? 'Elo'}</span>
          </div>
          <div className="top-actions">
            {household?.isDemo && config.demoEnabled && <span className="demo-label"><span />modo demonstração</span>}
            <button type="button" className="icon-button" onClick={() => setNotices(true)} aria-label={hasPending ? 'Ver avisos de vencimento (há pendências)' : 'Ver avisos de vencimento'}>
              <Icon name="bell" />{hasPending && <i className="notification-dot" />}
            </button>
            <button type="button" className="top-people" onClick={() => navigate('/nosso-espaco')}><Duo /><span className="people-names">{coupleLabel}</span><Icon name="down" /></button>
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
          <div className="form-footer"><button type="button" className="button primary" onClick={() => { setNotices(false); navigate('/contas-fixas'); }}>Ver calendário de contas</button></div>
        </Modal>
      )}
    </ViewCtx.Provider>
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
