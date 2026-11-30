import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useMe } from '../hooks/queries';
import { useAuth } from './auth';

interface Prefs {
  animations: boolean;
  hideValues: boolean;
  systemReducedMotion: boolean;
  setAnimations: (v: boolean) => void;
  setHideValues: (v: boolean) => void;
}

const PrefsCtx = createContext<Prefs>({
  animations: true, hideValues: false, systemReducedMotion: false, setAnimations: () => {}, setHideValues: () => {},
});

/**
 * Preferências de animação e privacidade do casal, salvas no servidor
 * (households.preferences) e aplicadas a TODO o app (cartões, tabelas,
 * gráficos, detalhes). prefers-reduced-motion do sistema sempre vence.
 */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const me = useMe(!!session);
  const qc = useQueryClient();
  const server = me.data?.household?.preferences ?? {};
  const [override, setOverride] = useState<{ animations?: boolean; hideValues?: boolean }>({});
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  const animationsPref = override.animations ?? server.animations ?? true;
  const hideValues = override.hideValues ?? server.hideValues ?? false;
  const animations = animationsPref && !reduced;

  useEffect(() => {
    document.body.classList.toggle('motion-off', !animations);
  }, [animations]);

  const persist = useCallback(async (patch: { animations?: boolean; hideValues?: boolean }) => {
    setOverride((o) => ({ ...o, ...patch }));
    if (!me.data?.household) return;
    try {
      await api('PATCH', '/household', { preferences: patch });
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch {
      /* a preferência local continua aplicada nesta sessão */
    }
  }, [me.data?.household, qc]);

  const value = useMemo<Prefs>(() => ({
    animations, hideValues, systemReducedMotion: reduced,
    setAnimations: (v) => void persist({ animations: v }),
    setHideValues: (v) => void persist({ hideValues: v }),
  }), [animations, hideValues, reduced, persist]);

  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}

export const usePrefs = () => useContext(PrefsCtx);
