#!/usr/bin/env node
/**
 * Cria a conta de DEMONSTRAÇÃO isolada (Ana & Lucas, dados sintéticos do protótipo).
 *  - Usa uma conta própria (demo@elo.local por padrão); nunca toca em contas reais.
 *  - Recusa rodar fora do Supabase local, a menos que ALLOW_REMOTE_DEMO_SEED=staging.
 *  - Usa as mesmas RPCs do app (regras, idempotência e RLS valem igual).
 *  - Não existe "restaurar demonstração" que apague registros: rodar de novo cria
 *    outra conta demo nova se a anterior já existir com dados.
 * Uso: pnpm seed:demo   (requer apps/api/.dev.vars gerado por pnpm env:local)
 */
import { createRequire } from 'node:module';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const require = createRequire(resolve(root, 'apps/api/package.json'));
const { createClient } = require('@supabase/supabase-js');

const vars = Object.fromEntries(readFileSync(resolve(root, 'apps/api/.dev.vars'), 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const url = process.env.SUPABASE_URL ?? vars.SUPABASE_URL;
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)/.test(url);
if (!isLocal && process.env.ALLOW_REMOTE_DEMO_SEED !== 'staging') {
  console.error('Recusado: o seed de demonstração só roda no Supabase local (ou em homologação com ALLOW_REMOTE_DEMO_SEED=staging).');
  process.exit(1);
}
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY ?? vars.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const email = process.env.DEMO_EMAIL ?? `demo+${Date.now().toString(36)}@elo.local`;
const password = `Demo${randomBytes(6).toString('hex')}9`;
const { error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (cErr) throw cErr;
const anon = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY ?? vars.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const { data: s, error: sErr } = await anon.auth.signInWithPassword({ email, password });
if (sErr) throw sErr;
const db = createClient(url, process.env.SUPABASE_PUBLISHABLE_KEY ?? vars.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${s.session.access_token}` } } });

const rpc = async (fn, args) => {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
};
const k = () => `demo-${randomUUID()}`;

// Datas relativas ao mês corrente em São Paulo (nada fixo).
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const ym = today.slice(0, 7);
const day = Math.min(Number(today.slice(8)), 28);
const d = (n) => `${ym}-${String(Math.min(n, day)).padStart(2, '0')}`;
const prev = (() => { const [y, m] = ym.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 2, 1)); return dt.toISOString().slice(0, 7); })();

const hh = await rpc('complete_onboarding', { p: { person1: 'Ana', person2: 'Lucas', city: 'São Paulo', state: 'SP', openingBalance: '2900.00', startDate: `${prev}-28`, accountName: 'Conta do casal' } });
{
  const { error } = await admin.from('households').update({ is_demo: true }).eq('id', hh.id);
  if (error) throw new Error(`Não foi possível marcar a conta como demonstração: ${error.message}`);
}
const { data: people } = await db.from('household_people').select('id,position').order('position');
const [ana, lucas] = [people[0].id, people[1].id];
const { data: cats } = await db.from('categories').select('id,name');
const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));
const { data: accs } = await db.from('accounts').select('id');
const cash = accs[0].id;

const inv = {};
for (const [name, subtype, opening, extra] of [
  ['Tesouro Selic', 'tesouro_selic', '21400.00', { indexer: 'Selic', liquidity: 'D+0', institution: 'Tesouro Nacional' }],
  ['CDB liquidez diária', 'cdb', '11400.00', { indexer: '% do CDI', liquidity: 'diária', institution: 'Banco exemplo' }],
  ['Tesouro IPCA+', 'tesouro_ipca', '9700.00', { indexer: 'IPCA + taxa', liquidity: 'D+1', institution: 'Tesouro Nacional' }],
]) {
  const r = await rpc('create_account', { p: { name, kind: 'investment', subtype, openingBalance: opening, openingDate: `${prev}-28`, createdByPersonId: ana, ...extra }, p_idempotency_key: k(), p_request_hash: 'seed' });
  inv[subtype] = r.id;
}

const tx = (kind, description, amount, date, person, category) =>
  rpc('create_transaction', { p: { kind, description, amount, date, accountId: cash, categoryId: cat[category] ?? null, createdByPersonId: person, scope: 'shared' }, p_idempotency_key: k(), p_request_hash: 'seed' });

await tx('income', 'Salário de Ana', '7000.00', d(6), ana, 'Salário');
await tx('income', 'Salário de Lucas', '5500.00', d(6), lucas, 'Salário');
await tx('income', 'Projeto freelance', '1800.00', d(16), ana, 'Renda extra');
for (const [desc, v, dd, p, c] of [
  ['Aluguel', '2400.00', 5, ana, 'Moradia'], ['Energia · mês anterior', '210.00', 7, ana, 'Moradia'], ['Plano de celular', '120.00', 8, ana, 'Serviços'],
  ['Academia', '180.00', 9, lucas, 'Saúde'], ['Condomínio', '620.00', 10, lucas, 'Moradia'], ['Streaming', '55.00', 11, ana, 'Lazer'],
  ['Parcela do carro', '900.00', 12, lucas, 'Transporte'], ['Jantar a dois', '350.00', 13, ana, 'Alimentação'], ['Compras da casa', '415.00', 14, lucas, 'Compras'],
  ['Farmácia', '300.00', 15, ana, 'Saúde'], ['Combustível', '290.00', 16, lucas, 'Transporte'], ['Café e restaurante', '260.00', 17, lucas, 'Alimentação'],
  ['Supermercado', '680.00', 18, ana, 'Alimentação'],
]) await tx('expense', desc, v, d(dd), p, c);
for (const [to, p] of [[inv.tesouro_selic, ana], [inv.cdb, lucas]]) {
  await rpc('create_transaction', { p: { kind: 'transfer', description: 'Aporte mensal', amount: '1000.00', date: d(17), fromAccountId: cash, toAccountId: to, createdByPersonId: p }, p_idempotency_key: k(), p_request_hash: 'seed' });
}

for (const [desc, amount, dueDay, resp, c] of [
  ['Seguro do carro', '190.00', 20, lucas, 'Transporte'], ['Energia elétrica', '230.00', 23, ana, 'Moradia'], ['Internet fibra', '129.90', 25, ana, 'Serviços'],
]) await rpc('create_bill_rule', { p: { description: desc, expectedAmount: amount, dueDay, responsiblePersonId: resp, categoryId: cat[c], startMonth: ym, createdByPersonId: ana }, p_idempotency_key: k(), p_request_hash: 'seed' });

for (const [name, kind, target, date, alloc, acc] of [
  ['Nossa próxima viagem', 'travel', '15000.00', `${Number(ym.slice(0, 4)) + 1}-07-01`, '10500.00', inv.tesouro_selic],
  ['Nosso primeiro lar', 'home', '80000.00', `${Number(ym.slice(0, 4)) + 3}-12-01`, '9700.00', inv.tesouro_ipca],
  ['Reserva de emergência', 'emergency', '30000.00', `${Number(ym.slice(0, 4)) + 1}-04-01`, '11400.00', inv.cdb],
]) {
  const { data: g, error } = await db.from('goals').insert({ household_id: hh.id, name, kind, target_amount: target, target_date: date, priority: 2 }).select('id').single();
  if (error) throw error;
  await rpc('allocate_goal', { p_goal: g.id, p: { mode: 'existing', amount: alloc, date: d(18), accountId: acc, createdByPersonId: ana }, p_idempotency_key: k(), p_request_hash: 'seed' });
}
await rpc('save_salary_contract', { p: { personId: ana, kind: 'clt', gross: '9500.00', healthPlan: '350.00', createdByPersonId: ana }, p_idempotency_key: k(), p_request_hash: 'seed' });
await rpc('save_salary_contract', { p: { personId: lucas, kind: 'clt', gross: '7000.00', healthPlan: '250.00', createdByPersonId: lucas }, p_idempotency_key: k(), p_request_hash: 'seed' });

// Cartão de crédito com compras à vista e parceladas (fecha dia 3, vence dia 10).
const card = await rpc('create_credit_card', { p: { name: 'Nubank do casal', brand: 'Mastercard', closingDay: 3, dueDay: 10, creditLimit: '8000.00', createdByPersonId: ana }, p_idempotency_key: k(), p_request_hash: 'seed' });
const buy = (description, totalAmount, installments, purchaseDate, category, person) =>
  rpc('create_card_purchase', { p: { cardAccountId: card.id, description, totalAmount, installments, purchaseDate, categoryId: cat[category] ?? null, createdByPersonId: person }, p_idempotency_key: k(), p_request_hash: 'seed' });
const prevDay = (n) => `${prev}-${String(n).padStart(2, '0')}`;
await buy('Passagens para a viagem', '2400.00', 6, prevDay(15), 'Lazer', lucas);
await buy('Geladeira nova', '3600.00', 10, d(12), 'Moradia', ana);
await buy('Mercado do mês', '480.00', 1, d(20), 'Alimentação', lucas);
await buy('Presente de aniversário', '259.90', 2, d(22), 'Compras', ana);
// A primeira fatura das passagens já foi paga.
await rpc('pay_card_invoice', { p_card: card.id, p: { invoiceMonth: ym, amount: '400.00', date: d(10), fromAccountId: cash, createdByPersonId: lucas }, p_idempotency_key: k(), p_request_hash: 'seed' });

// Credenciais só neste computador (arquivo ignorado pelo Git).
const { writeFileSync } = await import('node:fs');
writeFileSync(resolve(root, '.demo-login.local'), `E-mail: ${email}
Senha: ${password}
`);
console.log('Conta de demonstração criada (dados sintéticos, isolados):');
console.log(`  e-mail: ${email}`);
console.log(`  senha:  ${password}`);
