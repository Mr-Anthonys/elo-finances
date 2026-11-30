import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { choosePerson } from './helpers.js';

const state = resolve(import.meta.dirname, '.auth/state.json');
test.use({ storageState: state });

test('segundo dispositivo vê os mesmos dados do banco (não é estado local)', async ({ page, browser }) => {
  const other = await browser.newContext({ storageState: state });
  const page2 = await other.newPage();
  const desc = `Sessão2-${Date.now().toString(36)}`;
  await page.goto('/lancamentos');
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await choosePerson(page, 'Caio');
  await page.getByLabel('Descrição').fill(desc);
  await page.getByLabel('Valor (R$)').fill('12,34');
  await page.getByLabel('Conta', { exact: true }).selectOption({ index: 1 });
  await page.locator('.modal').getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByText(desc)).toBeVisible();
  await page2.goto('/lancamentos');
  await expect(page2.getByText(desc)).toBeVisible();
  await other.close();
});

test('privacidade dos valores vale para cartões, tabelas e persiste', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ocultar valores' }).click();
  await expect(page.locator('.balance-amount')).toHaveText('••••••');
  await page.goto('/lancamentos');
  await expect(page.locator('td.amount').first()).toContainText('••••••');
  await page.reload();
  await expect(page.locator('td.amount').first()).toContainText('••••••');
  await page.goto('/');
  await page.getByRole('button', { name: 'Mostrar valores' }).click();
  await expect(page.locator('.balance-amount')).toContainText('R$');
});

test('modal acessível por teclado: foco inicial, Esc fecha e devolve o foco', async ({ page }) => {
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Novo lançamento' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Um novo movimento.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
});

test.describe('movimento reduzido do sistema', () => {
  test.use({ reducedMotion: 'reduce' });
  test('desliga animações', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/motion-off/);
    await page.goto('/nosso-espaco');
    await page.getByRole('tab', { name: 'Do seu jeito' }).click();
    await expect(page.getByRole('switch', { name: 'Animações' })).toBeDisabled();
  });
});

test('estado de erro com tentar novamente quando a API cai', async ({ page }) => {
  await page.route('**/api/v1/dashboard**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'internal_error', message: 'Não foi possível concluir agora. Tente novamente.', correlationId: 'x' } }) }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible({ timeout: 20_000 });
});
