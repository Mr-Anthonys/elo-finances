import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';

test.use({ storageState: resolve(import.meta.dirname, '.auth/state.json') });

const ROUTES = ['/', '/lancamentos', '/carteira', '/carteira/cartoes', '/contas-fixas', '/salarios', '/planos', '/insights', '/nosso-espaco'];
const WIDTHS = [1440, 1280, 768, 390, 360];

for (const width of WIDTHS) {
  test(`sem rolagem horizontal e com título em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { scrollW, inner } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, inner: window.innerWidth }));
      expect(scrollW, `${route} @${width}px`).toBeLessThanOrEqual(inner);
      if (width <= 390) await page.screenshot({ path: `test-results/responsive/${width}${route === '/' ? '/home' : route}.png`, fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}

test('celular: barra inferior, folha "Mais" e botão de adicionar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.sidebar')).toBeHidden();
  const bar = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Mais' }).click();
  const sheet = page.getByRole('dialog', { name: 'Mais opções' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('link', { name: 'Carteira e cartões' }).click();
  await expect(page).toHaveURL(/\/carteira$/);
  await expect(sheet).toHaveCount(0);
  await bar.getByRole('button', { name: 'Adicionar registro' }).click();
  await expect(page.getByRole('dialog', { name: 'O que vocês querem registrar?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('rotas da SPA abrem direto e após refresh', async ({ page }) => {
  for (const route of ['/carteira', '/salarios']) {
    await page.goto(route);
    await expect(page.locator('main h1')).toBeVisible();
    await page.reload();
    await expect(page.locator('main h1')).toBeVisible();
  }
});
