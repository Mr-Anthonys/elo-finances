import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { AuthProvider } from './app/auth';
import { PrefsProvider } from './app/prefs';
import { ToastProvider } from './app/toast';
import { router } from './app/router';
import './styles/prototype.css';
import './styles/app.css';
import './styles/theme.css';
import './styles/nav.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => count < 2 && ((err as { status?: number }).status ?? 500) >= 500,
      refetchOnWindowFocus: true, // segundo dispositivo: dados recarregados do servidor ao voltar à aba
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PrefsProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </PrefsProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
