import { createClient } from '@supabase/supabase-js';
import { config } from './env';

/** Cliente do navegador: chave publishable + sessão do Supabase Auth (fluxo PKCE). */
export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
