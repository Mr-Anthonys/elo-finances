import { test, expect, type Page } from '@playwright/test';
import { choosePerson, confirmationLink, login, testPassword, uniqueEmail } from './helpers.js';

/**
 * Jornada mínima do prompt (§12): criar conta → confirmar e-mail → perfis →
 * saldo inicial → receita/despesa → conta fixa paga → salário recebido →
 * aporte → meta → conferir dashboard/carteira → sair e entrar novamente.
 * Valores esperados calculados à parte (ver comentários).
 */
const modal = (page: Page) => page.locator('.modal');
const submit = (page: Page, name: string) => modal(page).getByRole('button', { name, exact: true }).click();
const closed = (page: Page) => expect(modal(page)).toHaveCount(0);
const totals = async (page: Page) => {
  await page.goto('/carteira');
  const cards = page.locator('.stat-card strong');
  await expect(cards.first()).toBeVisible();
  return (await cards.allTextContents()).map((t) => t.replace(/\s+/g, ' ')); // Intl usa espaço não separável após R$
};

test('jornada completa do casal', async ({ page }) => {
  test.setTimeout(240_000);
  const email = uniqueEmail('journey');
  const password = testPassword();

  // 1. Cadastro + confirmação pelo link real enviado ao Mailpit
  await page.goto('/cadastro');
  await page.getByLabel('E-mail do casal').fill(email);
  await page.getByLabel('Senha compartilhada').fill(password);
  await page.getByLabel('Confirme a senha').fill(password);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('Enviamos um link de confirmação')).toBeVisible();
  await page.goto(await confirmationLink(email));
  await page.waitForURL('**/boas-vindas');

  // 2. Perfis + saldo inicial datado
  await page.getByLabel('Pessoa 1').fill('Ana');
  await page.getByLabel('Pessoa 2').fill('Lucas');
  await page.getByLabel('Cidade').fill('Recife');
  await page.getByLabel('UF').selectOption('PE');
  await page.getByLabel('Saldo disponível hoje (R$)').fill('1.000,00');
  await page.getByRole('button', { name: 'Criar nosso espaço' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.locator('.balance-amount')).toContainText('1.000,00');

  // 3. Receita e despesa (quem incluiu é obrigatório)
  for (const [tipo, desc, valor, person, cat] of [['Receita', 'Freela', '5.000,00', 'Ana', 'Renda extra'], ['Despesa', 'Mercado', '200,00', 'Lucas', 'Alimentação']] as const) {
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await modal(page).getByRole('button', { name: tipo, exact: true }).click();
    await page.getByLabel('Descrição').fill(desc);
    await page.getByLabel('Valor (R$)').fill(valor);
    await page.getByLabel('Categoria').selectOption({ label: cat });
    await page.getByLabel('Conta', { exact: true }).selectOption({ label: 'Conta do casal' });
    await submit(page, 'Salvar lançamento');
    await expect(modal(page).getByText('Escolha quem está incluindo.')).toBeVisible(); // sem pessoa → bloqueado
    await choosePerson(page, person);
    await submit(page, 'Salvar lançamento');
    await closed(page);
  }
  await expect(page.locator('.balance-amount')).toContainText('5.800,00'); // 1000 + 5000 − 200

  // 4. Conta fixa: cadastrar e pagar
  await page.goto('/contas-fixas');
  await page.getByRole('button', { name: 'Nova conta' }).click();
  await choosePerson(page, 'Ana');
  await page.getByLabel('Nome da conta').fill('Internet');
  await page.getByLabel('Valor previsto (R$)').fill('150,00');
  await page.getByLabel('Dia do vencimento').fill('31');
  await page.getByLabel('Responsável').selectOption({ label: 'Lucas' });
  await submit(page, 'Salvar conta');
  await closed(page);
  await page.getByRole('button', { name: 'Marcar como pago' }).click();
  await choosePerson(page, 'Lucas');
  await submit(page, 'Confirmar pagamento');
  await closed(page);
  await expect(page.locator('tr', { hasText: 'Internet' }).getByText('Pago')).toBeVisible();

  // 5. Salário: configurar, salvar folha (snapshot) e registrar recebimento
  await page.goto('/salarios');
  await page.getByRole('button', { name: 'Configurar salário de Ana' }).click();
  await choosePerson(page, 'Ana');
  await page.getByLabel('Salário bruto (R$)').fill('3.000,00');
  await submit(page, 'Salvar salário');
  await closed(page);
  const anaCard = page.locator('section.card', { has: page.getByRole('heading', { name: 'Ana' }) });
  await expect(anaCard.locator('.salary-net')).toContainText('2.751,40'); // 3000 − INSS 248,60 − IRRF 0 (redução Lei 15.270)
  await expect(anaCard.locator('.fgts')).toContainText('240,00');
  await anaCard.getByRole('button', { name: 'Salvar folha' }).click();
  await choosePerson(page, 'Ana');
  await submit(page, 'Salvar folha');
  await closed(page);
  await anaCard.getByRole('button', { name: 'Registrar recebimento' }).click();
  await choosePerson(page, 'Lucas');
  await submit(page, 'Registrar recebimento');
  await closed(page);
  await expect(anaCard.getByText('Líquido recebido')).toBeVisible();

  // 6. Investimento + aporte
  await page.goto('/carteira');
  await page.getByRole('button', { name: 'Nova conta' }).click();
  await choosePerson(page, 'Ana');
  await page.getByLabel('Nome', { exact: true }).fill('Reserva Selic');
  await submit(page, 'Salvar conta');
  await closed(page);
  await page.getByRole('button', { name: 'Aporte ou resgate' }).click();
  await choosePerson(page, 'Ana');
  await page.getByLabel('Descrição').fill('Aporte mensal');
  await page.getByLabel('Valor (R$)').fill('1.000,00');
  await page.getByLabel('De (origem)').selectOption({ label: 'Conta do casal' });
  await page.getByLabel('Para (destino)').selectOption({ label: 'Reserva Selic (investimento)' });
  await expect(modal(page).getByText('Aporte: sai do disponível')).toBeVisible();
  await submit(page, 'Salvar lançamento');
  await closed(page);

  // 7. Meta: alocar dinheiro já investido (não cria patrimônio)
  await page.goto('/planos');
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByLabel('Nome do plano').fill('Reserva');
  await page.getByLabel('Tipo').selectOption({ label: 'Reserva de emergência' });
  await page.getByLabel('Valor da meta (R$)').fill('6.000,00');
  await page.getByLabel('Prazo').fill('2027-12-01');
  await submit(page, 'Salvar nosso plano');
  await closed(page);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await modal(page).getByRole('button', { name: /Alocar o que já está investido/ }).click();
  await choosePerson(page, 'Lucas');
  await page.getByLabel('Quanto vamos guardar? (R$)').fill('600,00');
  await page.getByLabel('Conta onde o dinheiro já está').selectOption({ label: 'Reserva Selic' });
  await submit(page, 'Guardar no nosso plano');
  await closed(page);
  await expect(page.locator('.plan-card').first()).toContainText('10% do caminho');

  // 8. Conferência: 1000 + 5000 − 200 − 150 + 2751,40 = 8401,40; aporte 1000 → disponível 7401,40
  expect(await totals(page)).toEqual(['R$ 8.401,40', 'R$ 7.401,40', 'R$ 1.000,00']);

  // 9. Sair e entrar novamente: mesmos dados vindos do banco
  await page.getByRole('button', { name: 'Sair da conta do casal' }).click();
  await page.waitForURL('**/entrar');
  await login(page, email, password);
  await page.waitForURL('**/carteira'); // volta para onde estava antes de sair
  await page.goto('/');
  await expect(page.locator('.balance-amount')).toContainText('7.401,40');
});
