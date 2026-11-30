import { chromium, type FullConfig } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { admin, login, testPassword, uniqueEmail, API } from './helpers.js';

/**
 * Cria um casal de TESTE confirmado (somente no Supabase local), faz o
 * onboarding e salva a sessão para os testes que não testam o cadastro.
 */
export default async function globalSetup(config: FullConfig) {
  const health = await fetch(`${API}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`API indisponível em ${API}. Rode "pnpm dev" antes do E2E.`);
  const email = uniqueEmail('setup');
  const password = testPassword();
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;

  const baseURL = config.projects[0]!.use.baseURL!;
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
  const page = await browser.newPage({ baseURL });
  await login(page, email, password);
  await page.waitForURL('**/boas-vindas');
  await page.getByLabel('Pessoa 1').fill('Bia');
  await page.getByLabel('Pessoa 2').fill('Caio');
  await page.getByLabel('Cidade').fill('Campinas');
  await page.getByLabel('Saldo disponível hoje (R$)').fill('1.500,00');
  await page.getByRole('button', { name: 'Criar nosso espaço' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  const dir = resolve(import.meta.dirname, '.auth');
  mkdirSync(dir, { recursive: true });
  await page.context().storageState({ path: resolve(dir, 'state.json') });
  writeFileSync(resolve(dir, 'account.json'), JSON.stringify({ email }));
  await browser.close();
}
