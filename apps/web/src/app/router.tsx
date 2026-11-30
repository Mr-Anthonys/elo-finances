import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router';
import { useAuth } from './auth';
import { useMe } from '../hooks/queries';
import { AppShell } from '../components/AppShell';
import { ErrorState, LoadingState } from '../components/ui';
import { LoginPage, SignupPage, RecoverPage, ResetPasswordPage, AuthCallbackPage, OnboardingPage } from '../features/auth/AuthPages';

const FullLoading = () => <div className="page-loading" style={{ padding: 40 }}><div style={{ width: 320 }}><LoadingState /></div></div>;

/** Exige sessão válida do Supabase Auth. */
function RequireAuth() {
  const { session, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <FullLoading />;
  if (!session) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Exige casal cadastrado; senão, leva ao onboarding. */
function RequireHousehold() {
  const me = useMe();
  if (me.isLoading) return <FullLoading />;
  if (me.isError) return <div style={{ padding: 40 }}><ErrorState error={me.error} onRetry={() => void me.refetch()} /></div>;
  if (!me.data?.household) return <Navigate to="/boas-vindas" replace />;
  return <Outlet />;
}

export const router = createBrowserRouter([{
  // Fallback enquanto a rota (lazy) é carregada na primeira visita.
  HydrateFallback: FullLoading,
  children: [
  { path: '/entrar', element: <LoginPage /> },
  { path: '/cadastro', element: <SignupPage /> },
  { path: '/recuperar-senha', element: <RecoverPage /> },
  { path: '/redefinir-senha', element: <ResetPasswordPage /> },
  { path: '/auth/callback', element: <AuthCallbackPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/boas-vindas', element: <OnboardingPage /> },
      {
        element: <RequireHousehold />,
        children: [{
          element: <AppShell />,
          children: [
            { path: '/', lazy: () => import('../features/dashboard/DashboardPage').then((m) => ({ Component: m.DashboardPage })) },
            { path: '/lancamentos', lazy: () => import('../features/transactions/TransactionsPage').then((m) => ({ Component: m.TransactionsPage })) },
            { path: '/carteira/cartoes', lazy: () => import('../features/cards/CardsPage').then((m) => ({ Component: m.CardsPage })) },
            { path: '/carteira', lazy: () => import('../features/wallet/WalletPage').then((m) => ({ Component: m.WalletPage })) },
            { path: '/contas-fixas', lazy: () => import('../features/bills/BillsPage').then((m) => ({ Component: m.BillsPage })) },
            { path: '/salarios', lazy: () => import('../features/salary/SalaryPage').then((m) => ({ Component: m.SalaryPage })) },
            { path: '/planos', lazy: () => import('../features/goals/GoalsPage').then((m) => ({ Component: m.GoalsPage })) },
            { path: '/insights', lazy: () => import('../features/insights/InsightsPage').then((m) => ({ Component: m.InsightsPage })) },
            { path: '/nosso-espaco', lazy: () => import('../features/settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })) },
          ],
        }],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]}]);
