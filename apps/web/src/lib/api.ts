import { supabase } from './supabase';
import { config } from './env';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>, public correlationId?: string) {
    super(message);
  }
}

/** Chave de idempotência: gerada UMA vez por intenção de envio (reenvios reutilizam). */
export const newKey = () => crypto.randomUUID();

async function token(): Promise<string | null> {
  const { data } = await supabase.auth.getSession(); // apenas para obter o JWT a enviar; a API valida com getClaims
  return data.session?.access_token ?? null;
}

export async function api<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, opts: { key?: string } = {}): Promise<T> {
  const t = await token();
  if (!t) throw new ApiError(401, 'unauthorized', 'Sessão expirada. Entre novamente.');
  const headers: Record<string, string> = { Authorization: `Bearer ${t}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['Idempotency-Key'] = opts.key ?? newKey();
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'network_error', 'Sem conexão com o servidor. Verifique sua internet e tente novamente.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    if (res.status === 401) await supabase.auth.signOut({ scope: 'local' });
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? 'Não foi possível concluir agora.', e?.fields, e?.correlationId);
  }
  return data as T;
}

/** Download autenticado (CSV/JSON) sem expor o token em URL. */
export async function download(path: string, filename: string): Promise<void> {
  const t = await token();
  const res = await fetch(`${config.apiUrl}/api/v1${path}`, { headers: { Authorization: `Bearer ${t}` } });
  if (!res.ok) throw new ApiError(res.status, 'download_failed', 'Não foi possível exportar agora.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
