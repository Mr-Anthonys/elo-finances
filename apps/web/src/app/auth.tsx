import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

interface AuthState { session: Session | null; ready: boolean; recovery: boolean }
const AuthCtx = createContext<AuthState>({ session: null, ready: false, recovery: false });

/**
 * Sessão do login compartilhado do casal. Ao trocar de usuário ou sair, o cache
 * privado (TanStack Query) é limpo para nenhum dado de uma sessão vazar para outra.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [state, setState] = useState<AuthState>({ session: null, ready: false, recovery: false });

  useEffect(() => {
    let lastUser: string | null = null;
    supabase.auth.getSession().then(({ data }) => {
      lastUser = data.session?.user.id ?? null;
      setState((s) => ({ ...s, session: data.session, ready: true }));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user.id ?? null;
      if (event === 'SIGNED_OUT' || user !== lastUser) qc.clear();
      lastUser = user;
      setState({ session, ready: true, recovery: event === 'PASSWORD_RECOVERY' });
    });
    return () => sub.subscription.unsubscribe();
  }, [qc]);

  return <AuthCtx.Provider value={state}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export async function signOut() {
  await supabase.auth.signOut();
}
