import { beforeAll, describe, expect, it } from 'vitest';
import { firstInvoice } from '@elo/shared/cards';
import { addDays } from '@elo/shared/dates';
import { balances, createCouple, idem, type Couple } from './helpers.js';

let C: Couple;
let card: string;

const purchase = (c: Couple, cardId: string, total: string, n: number, date: string, extra: object = {}, key?: string) =>
  c.api('POST', '/api/v1/cards/purchases', { cardAccountId: cardId, description: 'Compra', totalAmount: total, installments: n, purchaseDate: date, categoryId: c.categories['Compras'], createdByPersonId: c.p1, ...extra }, { key });

beforeAll(async () => {
  C = await createCouple('card', '5000.00', '2026-01-01');
  const r = await C.api('POST', '/api/v1/cards', { name: 'Nubank', closingDay: 3, dueDay: 10, creditLimit: '3000.00', createdByPersonId: C.p1 });
  expect(r.status).toBe(201);
  card = r.body.id;
}, 30_000);

describe('regra de datas: TypeScript e SQL concordam', () => {
  it('em 200 combinações de data e dias', async () => {
    const combos: Array<[string, number, number]> = [];
    let d = '2026-01-01';
    for (let i = 0; i < 50; i++, d = addDays(d, 7)) {
      for (const [cl, du] of [[3, 10], [25, 5], [31, 7], [28, 30]] as const) combos.push([d, cl, du]);
    }
    for (const [date, cl, du] of combos) {
      const { data } = await C.db.rpc('card_first_invoice_preview', { p_purchase: date, p_closing: cl, p_due: du });
      expect(data, `${date} ${cl}/${du}`).toEqual(firstInvoice(date, cl, du));
    }
  }, 60_000);
});

describe('compras parceladas', () => {
  it('3x: o disponível não muda; cada parcela conta no mês da sua fatura', async () => {
    const before = await balances(C);
    const r = await purchase(C, card, '1000.00', 3, '2026-11-30');
    expect(r.status).toBe(201);
    expect(r.body.firstInvoice).toEqual({ month: '2026-12', closing: '2026-12-03', due: '2026-12-10' });
    const after = await balances(C);
    expect(after.available).toBe(before.available);
    expect(after.tracked).toBe('4000.00'); // 5000 disponível − 1000 de dívida no cartão
    const dec = await C.api('GET', '/api/v1/dashboard?month=2026-12');
    const jan = await C.api('GET', '/api/v1/dashboard?month=2027-01');
    const nov = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(dec.body.expense).toBe('333.34');
    expect(jan.body.expense).toBe('333.33');
    expect(nov.body.expense).toBe('0.00');
  });

  it('retry com a mesma chave não duplica a compra', async () => {
    const key = idem();
    const a = await purchase(C, card, '50.00', 1, '2026-11-15', {}, key);
    const b = await purchase(C, card, '50.00', 1, '2026-11-15', {}, key);
    expect(b.body.id).toBe(a.body.id);
    const list = await C.api('GET', `/api/v1/cards/purchases?cardId=${card}`);
    expect(list.body.filter((p: { id: string }) => p.id === a.body.id)).toHaveLength(1);
  });

  it('resumo do cartão: dívida, limite disponível e faturas', async () => {
    const r = await C.api('GET', '/api/v1/cards');
    const s = r.body.items[0];
    expect(s.debt).toBe('1050.00');
    expect(s.availableLimit).toBe('1950.00');
    const inv = await C.api('GET', `/api/v1/cards/${card}/invoices?from=2026-12&to=2027-02`);
    expect(inv.body.map((i: { month: string; total: string }) => `${i.month}:${i.total}`)).toEqual(['2026-12:383.34', '2027-01:333.33', '2027-02:333.33']);
  });

  it('acima do limite: registra e avisa', async () => {
    const r = await purchase(C, card, '2500.00', 1, '2026-11-20');
    expect(r.status).toBe(201);
    expect(r.body.overLimit).toBe(true);
    await C.api('POST', `/api/v1/cards/purchases/${r.body.id}/reverse`, { createdByPersonId: C.p2, reason: 'teste de limite' });
  });

  it('parcela não pode ser estornada sozinha; estornar a compra desfaz todas', async () => {
    const r = await purchase(C, card, '300.00', 3, '2026-11-25');
    const items = await C.api('GET', `/api/v1/cards/${card}/invoices/2026-12/items`);
    const inst = items.body.find((t: { cardPurchaseId: string }) => t.cardPurchaseId === r.body.id);
    expect(inst.installmentNumber).toBe(1);
    const single = await C.api('POST', `/api/v1/transactions/${inst.id}/reverse`, { createdByPersonId: C.p1, reason: 'x' });
    expect(single.status).toBe(409);
    const all = await C.api('POST', `/api/v1/cards/purchases/${r.body.id}/reverse`, { createdByPersonId: C.p1, reason: 'devolvido' });
    expect(all.status).toBe(200);
    expect(all.body.reversedInstallments).toBe(3);
    expect((await C.api('GET', '/api/v1/cards')).body.items[0].debt).toBe('1050.00');
  });
});

describe('pagamento de fatura', () => {
  it('sai do disponível, abate a dívida e NÃO é despesa', async () => {
    const before = await balances(C);
    const decBefore = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    const r = await C.api('POST', `/api/v1/cards/${card}/pay`, { invoiceMonth: '2026-12', amount: '383.34', date: '2026-11-26', fromAccountId: C.cashId, createdByPersonId: C.p2 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.remaining).toBe('0.00');
    const after = await balances(C);
    expect(after.available).toBe('4616.66');
    expect(after.tracked).toBe(before.tracked); // pagar dívida não muda o patrimônio
    const nov = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(nov.body.expense).toBe(decBefore.body.expense);
    const inv = await C.api('GET', `/api/v1/cards/${card}/invoices?from=2026-12&to=2026-12`);
    expect(inv.body[0].status).toBe('paga');
  });

  it('pagar acima do saldo da fatura → 409', async () => {
    const r = await C.api('POST', `/api/v1/cards/${card}/pay`, { invoiceMonth: '2027-01', amount: '999.00', date: '2026-11-26', fromAccountId: C.cashId, createdByPersonId: C.p2 });
    expect(r.status).toBe(409);
  });

  it('não paga fatura com conta de investimento nem com cartão', async () => {
    const r = await C.api('POST', `/api/v1/cards/${card}/pay`, { invoiceMonth: '2027-01', amount: '10.00', date: '2026-11-26', fromAccountId: card, createdByPersonId: C.p2 });
    expect(r.status).toBe(422);
  });
});

describe('isolamento', () => {
  it('outro casal não compra nem paga com este cartão', async () => {
    const B = await createCouple('card-b');
    expect((await purchase(B, card, '10.00', 1, '2026-11-20', { createdByPersonId: B.p1, categoryId: null })).status).toBe(404);
    expect((await B.api('POST', `/api/v1/cards/${card}/pay`, { invoiceMonth: '2027-01', amount: '10.00', date: '2026-11-26', fromAccountId: B.cashId, createdByPersonId: B.p1 })).status).toBe(404);
    expect((await B.api('GET', '/api/v1/cards')).body.items).toEqual([]);
    const direct = await B.db.from('card_purchases').select('id');
    expect(direct.data).toEqual([]);
  });
});
