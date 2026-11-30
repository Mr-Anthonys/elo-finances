import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { choosePerson } from './helpers.js';

test.use({ storageState: resolve(import.meta.dirname, '.auth/state.json') });

test('antecipar as 2 últimas parcelas pela tela', async ({ page }) => {
  test.setTimeout(120_000);
  const card = `Antecipa ${Date.now().toString(36)}`;
  const modal = page.locator('.modal');
  await page.goto('/carteira/cartoes');
  await page.getByRole('button', { name: /Cadastrar cartão|Adicionar outro cartão/ }).first().click();
  await choosePerson(page, 'Bia');
  await page.getByLabel('Nome do cartão').fill(card);
  await page.getByLabel('Dia do fechamento').fill('3');
  await page.getByLabel('Dia do vencimento').fill('10');
  await modal.getByRole('button', { name: 'Salvar cartão' }).click();
  await expect(modal).toHaveCount(0);

  // Compra em 6x com a data de hoje (padrão do formulário)
  await page.locator('section.card', { hasText: card }).getByRole('button', { name: 'Compra' }).click();
  await choosePerson(page, 'Caio');
  await page.getByLabel('Descrição').fill('Sofá');
  await page.getByLabel('Valor total (R$)').fill('600,00');
  await page.getByLabel('Parcelas', { exact: true }).selectOption('6');
  await modal.getByRole('button', { name: 'Registrar compra' }).click();
  await expect(modal).toHaveCount(0);

  await page.getByRole('button', { name: 'Antecipar parcelas de Sofá' }).first().click();
  await expect(modal.getByText('Parcela 6/6')).toBeVisible();
  await page.getByLabel('Quantas parcelas antecipar?').selectOption('2');
  await expect(modal.getByText('as parcelas 5 e 6', { exact: false })).toBeVisible();
  await expect(modal.getByText(/As parcelas 2, 3, 4 seguem normalmente/)).toBeVisible();
  await choosePerson(page, 'Bia');
  await modal.getByRole('button', { name: 'Antecipar', exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByText(/Antecipadas as parcelas 5 e 6 para a fatura de/)).toBeVisible();
});
