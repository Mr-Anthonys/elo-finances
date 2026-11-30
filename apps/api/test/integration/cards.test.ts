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

describe('antecipar parcelas', () => {
  let A: Couple;
  let cardA: string;
  let today: string;
  beforeAll(async () => {
    A = await createCouple('antec', '5000.00', '2026-01-01');
    today = (await A.api('GET', '/api/v1/me')).body.today;
    cardA = (await A.api('POST', '/api/v1/cards', { name: 'Roxinho', closingDay: 3, dueDay: 10, createdByPersonId: A.p1 })).body.id;
  }, 30_000);

  it('antecipa as ÚLTIMAS parcelas para a fatura atual, sem mudar a dívida', async () => {
    const p = await purchase(A, cardA, '1000.00', 10, today);
    const current = firstInvoice(today, 3, 10);
    const before = (await A.api('GET', '/api/v1/cards')).body.items[0].debt;
    const list = await A.api('GET', `/api/v1/cards/purchases/${p.body.id}/installments`);
    expect(list.body.currentInvoice.month).toBe(current.month);
    expect(list.body.items.filter((i: { anticipable: boolean }) => i.anticipable)).toHaveLength(9); // a 1ª já está na fatura atual

    const r = await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, { count: 3, createdByPersonId: A.p2 });
    expect(r.status).toBe(201);
    expect(r.body.installments).toEqual([8, 9, 10]);
    expect(r.body.invoiceMonth).toBe(current.month);
    expect(r.body.charged).toBe('300.00');
    expect((await A.api('GET', '/api/v1/cards')).body.items[0].debt).toBe(before);

    const inv = await A.api('GET', `/api/v1/cards/${cardA}/invoices?from=${current.month}&to=${current.month}`);
    expect(inv.body[0].total).toBe('400.00'); // parcela 1 + 3 antecipadas
    const after = await A.api('GET', `/api/v1/cards/purchases/${p.body.id}/installments`);
    expect(after.body.items.filter((i: { anticipable: boolean }) => i.anticipable).map((i: { installmentNumber: number }) => i.installmentNumber)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('desconto do banco reduz a dívida e a despesa', async () => {
    const p = await purchase(A, cardA, '600.00', 6, today);
    const before = (await A.api('GET', '/api/v1/cards')).body.items[0].debt;
    const r = await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, { count: 2, amount: '180.00', createdByPersonId: A.p1 });
    expect(r.body.discount).toBe('20.00');
    const after = (await A.api('GET', '/api/v1/cards')).body.items[0].debt;
    expect(Number(before) - Number(after)).toBeCloseTo(20, 2);
  });

  it('não antecipa mais do que as parcelas futuras nem cobra acima da soma', async () => {
    const p = await purchase(A, cardA, '300.00', 3, today);
    expect((await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, { count: 3, createdByPersonId: A.p1 })).status).toBe(422);
    expect((await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, { count: 2, amount: '999.00', createdByPersonId: A.p1 })).status).toBe(422);
  });

  it('retry não antecipa duas vezes; estornar a compra desfaz tudo', async () => {
    const p = await purchase(A, cardA, '500.00', 5, today);
    const key = idem();
    const body = { count: 2, createdByPersonId: A.p1 };
    const r1 = await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, body, { key });
    const r2 = await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, body, { key });
    expect(r2.body.id).toBe(r1.body.id);
    const debtBefore = Number((await A.api('GET', '/api/v1/cards')).body.items[0].debt);
    await A.api('POST', `/api/v1/cards/purchases/${p.body.id}/reverse`, { createdByPersonId: A.p1, reason: 'devolvido' });
    const debtAfter = Number((await A.api('GET', '/api/v1/cards')).body.items[0].debt);
    expect(debtBefore - debtAfter).toBeCloseTo(500, 2);
  });

  it('outro casal não antecipa', async () => {
    const p = await purchase(A, cardA, '200.00', 2, today);
    const B = await createCouple('antec-b');
    expect((await B.api('POST', `/api/v1/cards/purchases/${p.body.id}/anticipate`, { count: 1, createdByPersonId: B.p1 })).status).toBe(404);
  });
});
