import { NavLink } from 'react-router';

/** Carteira agrupa contas/investimentos e cartões (menu mais curto). */
export function WalletTabs() {
  return (
    <nav className="page-tabs" aria-label="Seções da carteira">
      <NavLink to="/carteira" end className={({ isActive }) => (isActive ? 'active' : '')}>Contas e investimentos</NavLink>
      <NavLink to="/carteira/cartoes" className={({ isActive }) => (isActive ? 'active' : '')}>Cartões de crédito</NavLink>
    </nav>
  );
}
