import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';

const root = resolve(import.meta.dirname, '../..');
const require = createRequire(resolve(root, 'apps/api/package.json'));
const { createClient } = require('@supabase/supabase-js') as typeof import('@supabase/supabase-js');

export const vars = Object.fromEntries(
  readFileSync(resolve(root, 'apps/api/.dev.vars'), 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
) as Record<string, string>;

export const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:55324';
export const API = process.env.E2E_API_URL ?? 'http://127.0.0.1:4000';
export const admin = createClient(vars.SUPABASE_URL!, vars.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export const uniqueEmail = (label: string) => `e2e-${label}-${Date.now().toString(36)}@teste.elo`;
export const testPassword = () => `Teste${Math.random().toString(36).slice(2, 10)}7`;

/** Busca no Mailpit local o link de confirmação enviado pelo Supabase Auth. */
export async function confirmationLink(email: string, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const data = (await res.json()) as { messages?: Array<{ ID: string }> };
    const id = data.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML?: string; Text?: string };
      const body = `${msg.HTML ?? ''} ${msg.Text ?? ''}`;
      const m = /https?:\/\/[^\s"'<>]+\/auth\/v1\/verify[^\s"'<>]+/.exec(body);
      if (m) return m[0].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new Error(`Nenhum e-mail de confirmação para ${email} no Mailpit.`);
}

/** Escolhe a pessoa no seletor "Quem está incluindo?" dentro do modal aberto. */
export async function choosePerson(page: Page, name: string) {
  await page.locator('.modal .person-choice button', { hasText: name }).click();
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail do casal').fill(email);
  await page.getByLabel('Senha compartilhada').fill(password);
  await page.getByRole('button', { name: 'Entrar no nosso espaço' }).click();
}
