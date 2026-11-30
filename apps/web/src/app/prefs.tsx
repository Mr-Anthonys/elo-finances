import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useMe } from '../hooks/queries';
import { useAuth } from './auth';

export type Theme = 'dark' | 'light';

interface Prefs {
  animations: boolean;
  hideValues: boolean;
  theme: Theme;
  systemReducedMotion: boolean;
  setAnimations: (v: boolean) => void;
  setHideValues: (v: boolean) => void;
  setTheme: (v: Theme) => void;
}

const PrefsCtx = createContext<Prefs>({
  animations: true, hideValues: false, theme: 'dark', systemReducedMotion: false, setAnimations: () => {}, setHideValues: () => {}, setTheme: () => {},
});

const readCachedTheme = (): Theme => {
  try { return localStorage.getItem('elo-theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
};

/**
 * Preferências do casal salvas no servidor (households.preferences) e aplicadas
 * a TODO o app: animação, privacidade dos valores e tema (escuro por padrão).
 * prefers-reduced-motion do sistema sempre vence. O tema também fica em cache
 * local para ser aplicado antes do React carregar.
 */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const me = useMe(!!session);
  const qc = useQueryClient();
  const server = me.data?.household?.preferences ?? {};
  const [override, setOverride] = useState<{ animations?: boolean; hideValues?: boolean; theme?: Theme }>({});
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
  const theme: Theme = override.theme ?? server.theme ?? readCachedTheme();
  const animations = animationsPref && !reduced;

  useEffect(() => { document.body.classList.toggle('motion-off', !animations); }, [animations]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0e0d15' : '#f3f4f9');
    try { localStorage.setItem('elo-theme', theme); } catch { /* sem armazenamento: o tema vale nesta sessão */ }
  }, [theme]);

  const persist = useCallback(async (patch: { animations?: boolean; hideValues?: boolean; theme?: Theme }) => {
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
    animations, hideValues, theme, systemReducedMotion: reduced,
    setAnimations: (v) => void persist({ animations: v }),
    setHideValues: (v) => void persist({ hideValues: v }),
    setTheme: (v) => void persist({ theme: v }),
  }), [animations, hideValues, theme, reduced, persist]);

  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}

export const usePrefs = () => useContext(PrefsCtx);
