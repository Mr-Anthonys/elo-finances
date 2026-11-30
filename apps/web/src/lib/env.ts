/** Variáveis públicas (embutidas no bundle). Nenhum segredo aqui. */
function required(name: keyof ImportMetaEnv): string {
  const v = import.meta.env[name];
  if (!v) throw new Error(`Configuração ausente: ${name}. Veja apps/web/.env.example.`);
  return v;
}

export const config = {
  appEnv: import.meta.env.VITE_APP_ENV ?? 'development',
  appUrl: (import.meta.env.VITE_APP_URL ?? window.location.origin).replace(/\/$/, ''),
  apiUrl: required('VITE_API_URL').replace(/\/$/, ''),
  supabaseUrl: required('VITE_SUPABASE_URL'),
  supabaseKey: required('VITE_SUPABASE_PUBLISHABLE_KEY'),
  demoEnabled: import.meta.env.VITE_ENABLE_DEMO === 'true',
};
