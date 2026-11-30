import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { choosePerson } from './helpers.js';

test.use({ storageState: resolve(import.meta.dirname, '.auth/state.json') });

test('cartão: cadastrar, comprar parcelado pelo "+", ver fatura e pagar', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/carteira/cartoes');
  await page.getByRole('button', { name: /Cadastrar cartão|Adicionar outro cartão/ }).first().click();
  const modal = page.locator('.modal');
  await choosePerson(page, 'Bia');
  await page.getByLabel('Nome do cartão').fill('Cartão E2E');
  await page.getByLabel('Dia do fechamento').fill('3');
  await page.getByLabel('Dia do vencimento').fill('10');
  await page.getByLabel('Limite (opcional)').fill('5.000,00');
  await expect(modal.getByText('Melhor dia de compra', { exact: false })).toBeVisible();
  await modal.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(modal).toHaveCount(0);

  // Compra parcelada pelo botão global "Adicionar"
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await page.getByRole('menuitem', { name: /Compra no cartão/ }).click();
  await choosePerson(page, 'Caio');
  await page.getByLabel('Cartão', { exact: true }).selectOption({ label: 'Cartão E2E · fecha dia 3, vence dia 10' });
  await page.getByLabel('Descrição').fill('TV parcelada');
  await page.getByLabel('Valor total (R$)').fill('1.000,00');
  await page.getByLabel('Parcelas', { exact: true }).selectOption('3');
  await page.getByLabel('Data da compra').fill('2026-11-30');
  await expect(modal.getByText('1ª fatura: dezembro 2026')).toBeVisible();
  await expect(modal.getByText('1/3: R$ 333,34')).toBeVisible();
  await modal.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByText(/1ª parcela na fatura de dezembro 2026/)).toBeVisible();

  // Faturas do cartão
  const tile = page.locator('section.card', { hasText: 'Cartão E2E' });
  await expect(tile.locator('.cc-debt')).toContainText('1.000,00');
  await tile.getByRole('button', { name: 'Faturas' }).click();
  await expect(modal.getByText('dezembro 2026')).toBeVisible();
  await modal.getByRole('button', { name: /dezembro 2026/ }).click();
  await expect(modal.getByText('Parcela 1/3')).toBeVisible();
  await modal.getByRole('button', { name: 'Pagar fatura' }).click();
  await choosePerson(page, 'Bia');
  await modal.getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(modal).toHaveCount(0);
  await expect(tile.locator('.cc-debt')).toContainText('666,66');
});

test('tema: escuro por padrão e troca para claro em Nosso espaço', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', /dark|light/);
  await page.goto('/nosso-espaco');
  await page.getByRole('tab', { name: 'Do seu jeito' }).click();
  const sw = page.getByRole('switch', { name: 'Tema escuro' });
  const before = await page.locator('html').getAttribute('data-theme');
  await sw.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', before === 'dark' ? 'light' : 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', before === 'dark' ? 'light' : 'dark');
  await page.getByRole('tab', { name: 'Do seu jeito' }).click();
  await page.getByRole('switch', { name: 'Tema escuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', before!);
});
