import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { choosePerson } from './helpers.js';

test.use({ storageState: resolve(import.meta.dirname, '.auth/state.json') });

test('excluir conta fixa: só este mês e daqui em diante', async ({ page }) => {
  test.setTimeout(120_000);
  const name = `Streaming ${Date.now().toString(36)}`;
  await page.goto('/contas-fixas');
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const modal = page.locator('.modal');
  await choosePerson(page, 'Bia');
  await page.getByLabel('Nome da conta').fill(name);
  await page.getByLabel('Valor previsto (R$)').fill('39,90');
  await page.getByLabel('Dia do vencimento').fill('20');
  await page.getByLabel('Responsável').selectOption({ label: 'Caio' });
  await page.getByLabel('Começa em').fill('2026-11');
  await modal.getByRole('button', { name: 'Salvar conta' }).click();
  await expect(modal).toHaveCount(0);

  // Só este mês
  const row = page.locator('tr', { hasText: name });
  await row.getByRole('button', { name: `Excluir ${name}` }).click();
  await modal.getByRole('button', { name: /Só novembro 2026/ }).click();
  await choosePerson(page, 'Caio');
  await modal.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('tr', { hasText: name })).toHaveCount(0);

  // Dezembro em diante (a partir do mês selecionado no filtro)
  await page.getByLabel('Mês de referência').selectOption('2026-12');
  await page.locator('tr', { hasText: name }).getByRole('button', { name: `Excluir ${name}` }).click();
  await modal.getByRole('button', { name: /dezembro 2026 e os próximos/ }).click();
  await choosePerson(page, 'Bia');
  await modal.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('tr', { hasText: name })).toHaveCount(0);
  await page.getByLabel('Mês de referência').selectOption('2027-02');
  await expect(page.locator('tr', { hasText: name })).toHaveCount(0);
});
