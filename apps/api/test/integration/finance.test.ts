import { beforeAll, describe, expect, it } from 'vitest';
import { balances, createCouple, idem, type Couple } from './helpers.js';

const income = (c: Couple, amount: string, date = '2026-11-05', extra: object = {}) =>
  c.api('POST', '/api/v1/transactions', { kind: 'income', description: 'Receita', amount, date, accountId: c.cashId, categoryId: c.categories['Renda extra'], createdByPersonId: c.p1, ...extra });
const expense = (c: Couple, amount: string, date = '2026-11-06', extra: object = {}) =>
  c.api('POST', '/api/v1/transactions', { kind: 'expense', description: 'Despesa', amount, date, accountId: c.cashId, categoryId: c.categories['Moradia'], createdByPersonId: c.p2, ...extra });
const newInvestment = async (c: Couple, name = 'Tesouro Selic', opening = '0.00') => {
  const r = await c.api('POST', '/api/v1/accounts', { name, kind: 'investment', subtype: 'tesouro_selic', openingBalance: opening, openingDate: '2026-01-01', createdByPersonId: c.p1 });
  expect(r.status).toBe(201);
  return r.body.id as string;
};

describe('receitas e despesas', () => {
  let C: Couple;
  beforeAll(async () => { C = await createCouple('fin', '1000.00'); }, 30_000);

  it('saldo inicial datado entra no disponível sem virar receita', async () => {
    expect((await balances(C)).available).toBe('1000.00');
    const d = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(d.body.income).toBe('0.00');
  });

  it('receita/despesa confirmada altera o saldo uma única vez (retry idempotente)', async () => {
    const key = idem();
    const body = { kind: 'income', description: 'Freela', amount: '250.10', date: '2026-11-05', accountId: C.cashId, createdByPersonId: C.p1 };
    const r1 = await C.api('POST', '/api/v1/transactions', body, { key });
    const r2 = await C.api('POST', '/api/v1/transactions', body, { key });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(200);
    expect(r2.body.id).toBe(r1.body.id);
    expect(r2.body.replayed).toBe(true);
    expect((await balances(C)).available).toBe('1250.10');
  });

  it('mesma chave com payload diferente → 409', async () => {
    const key = idem();
    await income(C, '1.00', '2026-11-05', {});
    const a = await C.api('POST', '/api/v1/transactions', { kind: 'income', description: 'A', amount: '5.00', date: '2026-11-05', accountId: C.cashId, createdByPersonId: C.p1 }, { key });
    const b = await C.api('POST', '/api/v1/transactions', { kind: 'income', description: 'A', amount: '6.00', date: '2026-11-05', accountId: C.cashId, createdByPersonId: C.p1 }, { key });
    expect(a.status).toBe(201);
    expect(b.status).toBe(409);
  });

  it('sem Idempotency-Key a escrita é recusada', async () => {
    const { app, env } = await import('./helpers.js');
    const res = await app.request('/api/v1/transactions', { method: 'POST', headers: { Authorization: `Bearer ${C.token}`, 'Content-Type': 'application/json' }, body: '{}' }, env);
    expect(res.status).toBe(422);
  });

  it('valores com centavos não perdem precisão (0,10 + 0,20)', async () => {
    const before = (await balances(C)).available;
    await income(C, '0.10');
    await income(C, '0.20');
    const after = (await balances(C)).available;
    const { add } = await import('@elo/shared/money');
    expect(after).toBe(add(before, '0.30'));
  });

  it('despesa real pode deixar saldo negativo, com aviso', async () => {
    const r = await expense(C, '99999.00');
    expect(r.status).toBe(201);
    expect(r.body.negativeBalance).toBe(true);
    await C.api('POST', `/api/v1/transactions/${r.body.id}/reverse`, { createdByPersonId: C.p1, reason: 'teste' });
  });

  it('categoria de receita em despesa é recusada', async () => {
    const r = await expense(C, '10.00', '2026-11-06', { categoryId: C.categories['Salário'] });
    expect(r.status).toBe(422);
  });

  it('filtro por pessoa = quem incluiu; saldo total do casal não muda com o filtro', async () => {
    const all = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    const p2 = await C.api('GET', `/api/v1/dashboard?month=2026-11&person=${C.p2}`);
    expect(p2.body.availableNow).toBe(all.body.availableNow);
    expect(p2.body.income).toBe('0.00');
  });

  it('edição financeira = estorno + novo evento; descrição muda no próprio evento', async () => {
    const r = await expense(C, '40.00');
    const desc = await C.api('PATCH', `/api/v1/transactions/${r.body.id}`, { description: 'Água', createdByPersonId: C.p1 });
    expect(desc.body.replaced).toBe(false);
    const before = (await balances(C)).available;
    const amt = await C.api('PATCH', `/api/v1/transactions/${r.body.id}`, { amount: '45.00', createdByPersonId: C.p1 });
    expect(amt.body.replaced).toBe(true);
    const { sub } = await import('@elo/shared/money');
    expect((await balances(C)).available).toBe(sub(before, '5.00'));
    const old = await C.api('GET', `/api/v1/transactions/${r.body.id}`);
    expect(old.body.status).toBe('reversed');
  });
});

describe('transferências, aportes e resgates', () => {
  let C: Couple;
  let inv: string;
  beforeAll(async () => { C = await createCouple('trf', '2000.00'); inv = await newInvestment(C); }, 30_000);

  it('aporte reduz disponível, aumenta investimento e não é despesa nem receita', async () => {
    const r = await C.api('POST', '/api/v1/transfers', { kind: 'transfer', description: 'Aporte', amount: '500.00', date: '2026-11-10', fromAccountId: C.cashId, toAccountId: inv, createdByPersonId: C.p1 });
    expect(r.body.kind).toBe('contribution');
    const b = await balances(C);
    expect(b).toMatchObject({ available: '1500.00', invested: '500.00', tracked: '2000.00' });
    const d = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(d.body.expense).toBe('0.00');
    expect(d.body.contributions).toBe('500.00');
  });

  it('resgate volta ao disponível e não é receita operacional', async () => {
    const r = await C.api('POST', '/api/v1/transfers', { kind: 'transfer', description: 'Resgate', amount: '100.00', date: '2026-11-11', fromAccountId: inv, toAccountId: C.cashId, createdByPersonId: C.p1 });
    expect(r.body.kind).toBe('redemption');
    expect(await balances(C)).toMatchObject({ available: '1600.00', invested: '400.00', tracked: '2000.00' });
    const d = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(d.body.income).toBe('0.00');
  });

  it('aporte acima do saldo na data é bloqueado', async () => {
    const r = await C.api('POST', '/api/v1/transfers', { kind: 'transfer', description: 'Aporte', amount: '99999.00', date: '2026-11-10', fromAccountId: C.cashId, toAccountId: inv, createdByPersonId: C.p1 });
    expect(r.status).toBe(409);
  });

  it('aportes concorrentes não gastam o mesmo saldo duas vezes', async () => {
    const D = await createCouple('conc', '1000.00');
    const invD = await newInvestment(D);
    const body = { kind: 'transfer', description: 'Aporte', amount: '700.00', date: '2026-11-10', fromAccountId: D.cashId, toAccountId: invD, createdByPersonId: D.p1 };
    const results = await Promise.all([D.api('POST', '/api/v1/transfers', body), D.api('POST', '/api/v1/transfers', body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await balances(D)).toMatchObject({ available: '300.00', invested: '700.00' });
  });

  it('reavaliação ajusta o valor acompanhado sem mexer no disponível nem virar receita', async () => {
    const before = await balances(C);
    const r = await C.api('POST', `/api/v1/accounts/${inv}/valuations`, { marketValue: '420.00', date: '2026-11-20', createdByPersonId: C.p2 });
    expect(r.status).toBe(201);
    const after = await balances(C);
    expect(after.available).toBe(before.available);
    expect(after.invested).toBe('420.00');
    const acc = (await C.api('GET', '/api/v1/accounts')).body.items.find((a: { id: string }) => a.id === inv);
    expect(acc.netContributed).toBe('400.00'); // aporte ≠ rendimento
    expect(acc.lastValuationDate).toBe('2026-11-20');
  });
});

describe('metas', () => {
  let C: Couple;
  let inv: string;
  let goal: string;
  beforeAll(async () => {
    C = await createCouple('goal', '3000.00');
    inv = await newInvestment(C, 'CDB', '1000.00');
    goal = (await C.api('POST', '/api/v1/goals', { name: 'Reserva', kind: 'emergency', targetAmount: '5000.00', targetDate: '2027-12-01' })).body.id;
  }, 30_000);

  it('alocar dinheiro já investido não reduz disponível nem cria investimento', async () => {
    const before = await balances(C);
    const r = await C.api('POST', `/api/v1/goals/${goal}/allocate`, { mode: 'existing', amount: '600.00', date: '2026-11-15', accountId: inv, createdByPersonId: C.p1 });
    expect(r.status).toBe(201);
    const after = await balances(C);
    expect(after.available).toBe(before.available);
    expect(after.invested).toBe(before.invested);
    expect(after.tracked).toBe(before.tracked); // meta não soma patrimônio
  });

  it('o mesmo valor livre não pode ir para duas metas', async () => {
    const g2 = (await C.api('POST', '/api/v1/goals', { name: 'Viagem', kind: 'travel', targetAmount: '2000.00', targetDate: '2027-06-01' })).body.id;
    const r = await C.api('POST', `/api/v1/goals/${g2}/allocate`, { mode: 'existing', amount: '500.00', date: '2026-11-15', accountId: inv, createdByPersonId: C.p1 });
    expect(r.status).toBe(409); // só restam 400 livres
    const ok = await C.api('POST', `/api/v1/goals/${g2}/allocate`, { mode: 'existing', amount: '400.00', date: '2026-11-15', accountId: inv, createdByPersonId: C.p1 });
    expect(ok.status).toBe(201);
  });

  it('dinheiro novo = aporte + alocação atômicos; estorno desfaz ambos', async () => {
    const r = await C.api('POST', `/api/v1/goals/${goal}/allocate`, { mode: 'new_money', amount: '300.00', date: '2026-11-16', fromAccountId: C.cashId, toAccountId: inv, createdByPersonId: C.p2 });
    expect(r.status).toBe(201);
    expect(r.body.allocated).toBe('900.00');
    expect((await balances(C)).available).toBe('2700.00');
    const rev = await C.api('POST', `/api/v1/transactions/${r.body.eventId}/reverse`, { createdByPersonId: C.p1, reason: 'desisti' });
    expect(rev.status).toBe(200);
    expect((await balances(C)).available).toBe('3000.00');
    const g = (await C.api('GET', '/api/v1/goals')).body.find((x: { id: string }) => x.id === goal);
    expect(g.allocated).toBe('600.00');
  });

  it('resgate não pode usar valor reservado para metas', async () => {
    const r = await C.api('POST', '/api/v1/transfers', { kind: 'transfer', description: 'Resgate', amount: '100.00', date: '2026-11-17', fromAccountId: inv, toAccountId: C.cashId, createdByPersonId: C.p1 });
    expect(r.status).toBe(409);
  });

  it('queda de mercado mostra insuficiência sem inventar dinheiro', async () => {
    await C.api('POST', `/api/v1/accounts/${inv}/valuations`, { marketValue: '800.00', date: '2026-11-20', createdByPersonId: C.p1 });
    const goals = (await C.api('GET', '/api/v1/goals')).body as Array<{ name: string; allocated: string; shortfall: string }>;
    const total = goals.reduce((a, g) => a + Number(g.shortfall), 0);
    expect(total).toBeCloseTo(200, 2);
  });
});

describe('contas fixas', () => {
  let C: Couple;
  beforeAll(async () => { C = await createCouple('bill', '5000.00'); }, 30_000);

  it('dia 31 ajusta ao último dia (fev/2026 = 28, fev/2028 bissexto = 29) e não duplica', async () => {
    const rule = await C.api('POST', '/api/v1/bill-rules', {
      description: 'Aluguel', expectedAmount: '1500.00', dueDay: 31, responsiblePersonId: C.p1, categoryId: C.categories['Moradia'], startMonth: '2026-01', createdByPersonId: C.p1,
    });
    expect(rule.status).toBe(201);
    for (const [m, d] of [['2026-02', '2026-02-28'], ['2026-04', '2026-04-30'], ['2028-02', '2028-02-29'], ['2026-01', '2026-01-31']]) {
      const r = await C.api('GET', `/api/v1/bills?month=${m}`);
      const items = r.body.items.filter((o: { ruleId: string }) => o.ruleId === rule.body.id);
      expect(items, m).toHaveLength(1);
      expect(items[0].dueDate).toBe(d);
    }
    await C.api('GET', '/api/v1/bills?month=2026-02');
    const again = await C.db.from('bill_occurrences').select('id').eq('rule_id', rule.body.id).eq('competence', '2026-02-01');
    expect(again.data).toHaveLength(1);
  });

  it('pagar competência de outubro em novembro: baixa outubro e saída em novembro', async () => {
    const rule = await C.api('POST', '/api/v1/bill-rules', {
      description: 'Internet', expectedAmount: '120.00', dueDay: 25, responsiblePersonId: C.p2, startMonth: '2026-10', createdByPersonId: C.p1,
    });
    const oct = (await C.api('GET', '/api/v1/bills?month=2026-10')).body.items.find((o: { ruleId: string }) => o.ruleId === rule.body.id);
    expect(oct.displayStatus).toBe('vencido');
    const pay = await C.api('POST', `/api/v1/bill-occurrences/${oct.id}/pay`, { date: '2026-11-03', amount: '125.50', accountId: C.cashId, createdByPersonId: C.p2 });
    expect(pay.status).toBe(201);
    const after = (await C.api('GET', '/api/v1/bills?month=2026-10')).body.items.find((o: { id: string }) => o.id === oct.id);
    expect(after).toMatchObject({ status: 'paid', paidAmount: '125.50', paidDate: '2026-11-03' });
    const tx = await C.api('GET', `/api/v1/transactions/${pay.body.eventId}`);
    expect(tx.body).toMatchObject({ date: '2026-11-03', competence: '2026-10', kind: 'expense' });
    const dNov = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    const dOct = await C.api('GET', '/api/v1/dashboard?month=2026-10');
    expect(dNov.body.expense).toBe('125.50');
    expect(dOct.body.expense).toBe('0.00');
  });

  it('dois pagamentos simultâneos da mesma ocorrência geram uma única despesa', async () => {
    const rule = await C.api('POST', '/api/v1/bill-rules', {
      description: 'Academia', expectedAmount: '90.00', dueDay: 9, responsiblePersonId: C.p1, startMonth: '2026-11', createdByPersonId: C.p1,
    });
    const occ = (await C.api('GET', '/api/v1/bills?month=2026-11')).body.items.find((o: { ruleId: string }) => o.ruleId === rule.body.id);
    const body = { date: '2026-11-09', amount: '90.00', accountId: C.cashId, createdByPersonId: C.p1 };
    const res = await Promise.all([C.api('POST', `/api/v1/bill-occurrences/${occ.id}/pay`, body), C.api('POST', `/api/v1/bill-occurrences/${occ.id}/pay`, body)]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    const events = await C.db.from('financial_events').select('id').eq('bill_occurrence_id', occ.id);
    expect(events.data).toHaveLength(1);
  });

  it('estorno do pagamento volta a ocorrência para pendente e recalcula saldo', async () => {
    const rule = await C.api('POST', '/api/v1/bill-rules', {
      description: 'Luz', expectedAmount: '200.00', dueDay: 15, responsiblePersonId: C.p1, startMonth: '2026-11', createdByPersonId: C.p1,
    });
    const occ = (await C.api('GET', '/api/v1/bills?month=2026-11')).body.items.find((o: { ruleId: string }) => o.ruleId === rule.body.id);
    const before = (await balances(C)).available;
    const pay = await C.api('POST', `/api/v1/bill-occurrences/${occ.id}/pay`, { date: '2026-11-15', amount: '200.00', accountId: C.cashId, createdByPersonId: C.p1 });
    await C.api('POST', `/api/v1/transactions/${pay.body.eventId}/reverse`, { createdByPersonId: C.p2, reason: 'pago em duplicidade no banco' });
    expect((await balances(C)).available).toBe(before);
    const again = (await C.api('GET', '/api/v1/bills?month=2026-11')).body.items.find((o: { id: string }) => o.id === occ.id);
    expect(again.status).toBe('pending');
  });

  it('editar a regra a partir de um mês não reescreve pagamentos passados', async () => {
    const rule = await C.api('POST', '/api/v1/bill-rules', {
      description: 'Streaming', expectedAmount: '50.00', dueDay: 11, responsiblePersonId: C.p1, startMonth: '2026-10', createdByPersonId: C.p1,
    });
    const oct = (await C.api('GET', '/api/v1/bills?month=2026-10')).body.items.find((o: { ruleId: string }) => o.ruleId === rule.body.id);
    await C.api('POST', `/api/v1/bill-occurrences/${oct.id}/pay`, { date: '2026-10-11', amount: '50.00', accountId: C.cashId, createdByPersonId: C.p1 });
    await C.api('GET', '/api/v1/bills?month=2026-12');
    await C.api('PATCH', `/api/v1/bill-rules/${rule.body.id}`, { expectedAmount: '60.00', applyFrom: '2026-12', createdByPersonId: C.p1 });
    const get = async (m: string) => (await C.api('GET', `/api/v1/bills?month=${m}`)).body.items.find((o: { ruleId: string }) => o.ruleId === rule.body.id);
    expect((await get('2026-10')).expectedAmount).toBe('50.00');
    expect((await get('2026-11')).expectedAmount).toBe('50.00');
    expect((await get('2026-12')).expectedAmount).toBe('60.00');
  });
});

describe('salários', () => {
  let C: Couple;
  beforeAll(async () => { C = await createCouple('pay', '0.00'); }, 30_000);

  it('folha calculada, FGTS fora do líquido e do disponível, recebimento idempotente', async () => {
    const contract = await C.api('POST', '/api/v1/salary-contracts', {
      personId: C.p1, kind: 'clt', gross: '9500.00', healthPlan: '350.00', createdByPersonId: C.p2,
    });
    expect(contract.status).toBe(201);
    const prev = await C.api('POST', '/api/v1/payrolls/preview', { personId: C.p1, competence: '2026-10' });
    expect(prev.body.expectedPayDate).toBe('2026-11-07'); // nov/2026: 2 dom? 1 dom → 2(feriado Finados),3,4,5,6,7
    expect(prev.body.result).toMatchObject({ inss: '988.09', irrf: '1432.05', net: '6729.86', fgts: '760.00' });

    const save = await C.api('POST', '/api/v1/payrolls', { personId: C.p1, competence: '2026-10', createdByPersonId: C.p2 });
    expect(save.status).toBe(201);
    expect((await balances(C)).available).toBe('0.00'); // salvar folha não gera caixa

    const key = idem();
    const body = { date: '2026-11-06', amount: '6729.86', accountId: C.cashId, createdByPersonId: C.p2 };
    const r1 = await C.api('POST', `/api/v1/payrolls/${save.body.id}/receive`, body, { key });
    const r2 = await C.api('POST', `/api/v1/payrolls/${save.body.id}/receive`, body, { key });
    expect(r1.status).toBe(201);
    expect(r2.body.eventId).toBe(r1.body.eventId);
    const r3 = await C.api('POST', `/api/v1/payrolls/${save.body.id}/receive`, body);
    expect(r3.status).toBe(409);
    expect((await balances(C)).available).toBe('6729.86'); // FGTS não entra

    const tx = await C.api('GET', `/api/v1/transactions/${r1.body.eventId}`);
    expect(tx.body).toMatchObject({ competence: '2026-10', date: '2026-11-06', beneficiaryPersonId: C.p1, createdByPersonId: C.p2 });
    expect((await C.api('GET', '/api/v1/dashboard?month=2026-11')).body.income).toBe('6729.86');
    expect((await C.api('GET', '/api/v1/dashboard?month=2026-10')).body.income).toBe('0.00');
  });

  it('mudar o contrato não reescreve folha salva nem recebimento', async () => {
    await C.api('POST', '/api/v1/salary-contracts', { personId: C.p1, kind: 'clt', gross: '12000.00', createdByPersonId: C.p1 });
    const list = await C.api('GET', '/api/v1/payrolls?competence=2026-10');
    expect(list.body[0].totalEarnings).toBe('9500.00');
    expect(list.body[0].status).toBe('received');
  });

  it('sem tabela vigente exige holerite; não salva cálculo inventado', async () => {
    const r = await C.api('POST', '/api/v1/payrolls', { personId: C.p1, competence: '2027-02', createdByPersonId: C.p1 });
    expect(r.status).toBe(422);
    const ok = await C.api('POST', '/api/v1/payrolls', {
      personId: C.p1, competence: '2027-02', createdByPersonId: C.p1,
      overrides: { manualInss: '1000.00', manualIrrf: '2000.00' },
    });
    expect(ok.status).toBe(201);
  });

  it('competência dezembro → pagamento no ano seguinte com feriado de 1º/jan', async () => {
    const prev = await C.api('POST', '/api/v1/payrolls/preview', { personId: C.p1, competence: '2026-12' });
    expect(prev.body.expectedPayDate).toBe('2027-01-07');
  });

  it('feriado local cadastrado desloca o 5º dia útil', async () => {
    await C.api('POST', '/api/v1/holidays', { date: '2027-01-04', name: 'Feriado municipal de teste', scope: 'municipal' });
    const prev = await C.api('POST', '/api/v1/payrolls/preview', { personId: C.p1, competence: '2026-12' });
    expect(prev.body.expectedPayDate).toBe('2027-01-08');
  });
});

describe('exportação CSV', () => {
  it('respeita filtros, centavos e protege contra fórmulas', async () => {
    const C = await createCouple('csv', '100.00');
    await income(C, '1234.56', '2026-11-05', { description: '=HYPERLINK("http://mal")' });
    await expense(C, '10.05', '2026-11-06', { description: 'Pão' });
    await expense(C, '99.00', '2026-10-06', { description: 'Outubro' });
    const r = await C.api('GET', '/api/v1/exports/transactions.csv?month=2026-11&kind=all');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/csv');
    const { app, env } = await import('./helpers.js');
    const raw = await app.request('/api/v1/exports/transactions.csv?month=2026-11', { headers: { Authorization: `Bearer ${C.token}` } }, env);
    expect([...new Uint8Array(await raw.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8
    expect(r.text).toContain(`"'=HYPERLINK(""http://mal"")"`);
    expect(r.text).toContain('"1234,56"');
    expect(r.text).toContain('"-10,05"');
    expect(r.text).not.toContain('Outubro');
    expect(r.text.split('\r\n')[0]).toContain(';');
  });
});

describe('cenário sintético do protótipo (fixture de teste)', () => {
  it('saldo 8.420, investimentos 44.500 e patrimônio 52.920, sem somar metas', async () => {
    const C = await createCouple('fixture', '2900.00', '2026-10-31');
    const selic = await newInvestment(C, 'Tesouro Selic', '21400.00');
    const cdb = await newInvestment(C, 'CDB', '11400.00');
    await newInvestment(C, 'Tesouro IPCA+', '9700.00');
    for (const [v, d] of [['7000.00', '2026-11-06'], ['5500.00', '2026-11-06'], ['1800.00', '2026-11-16']] as const) await income(C, v, d);
    for (const v of ['2400', '210', '120', '180', '620', '55', '900', '350', '415', '300', '290', '260', '680']) await expense(C, `${v}.00`, '2026-11-14');
    for (const to of [selic, cdb]) {
      await C.api('POST', '/api/v1/transfers', { kind: 'transfer', description: 'Aporte', amount: '1000.00', date: '2026-11-17', fromAccountId: C.cashId, toAccountId: to, createdByPersonId: C.p1 });
    }
    const goal = (await C.api('POST', '/api/v1/goals', { name: 'Viagem', kind: 'travel', targetAmount: '15000.00', targetDate: '2027-07-01' })).body.id;
    await C.api('POST', `/api/v1/goals/${goal}/allocate`, { mode: 'existing', amount: '10500.00', date: '2026-11-18', accountId: selic, createdByPersonId: C.p1 });

    const d = await C.api('GET', '/api/v1/dashboard?month=2026-11');
    expect(d.body).toMatchObject({ income: '14300.00', expense: '6780.00', contributions: '2000.00', availableNow: '8420.00' });
    expect(await balances(C)).toMatchObject({ available: '8420.00', invested: '44500.00', tracked: '52920.00' });
  }, 60_000);
});

describe('orientações', () => {
  it('saldo inicial não conta como mês com dados: sem diagnóstico categórico', async () => {
    const C = await createCouple('ins', '5000.00', '2026-10-01');
    const r = await C.api('GET', '/api/v1/insights');
    expect(r.status).toBe(200);
    expect(r.body.context.monthsUsed).toEqual([]);
    expect(r.body.insights[0].id).toBe('setup');
    expect(r.body.insights.some((i: { id: string }) => i.id === 'essential-share')).toBe(false);
  });
});

describe('excluir contas fixas', () => {
  let C: Couple;
  const rule = async (desc: string, start = '2026-09') => (await C.api('POST', '/api/v1/bill-rules', {
    description: desc, expectedAmount: '100.00', dueDay: 15, responsiblePersonId: C.p1, startMonth: start, createdByPersonId: C.p1,
  })).body.id as string;
  const occ = async (ruleId: string, month: string) =>
    (await C.api('GET', `/api/v1/bills?month=${month}`)).body.items.find((o: { ruleId: string }) => o.ruleId === ruleId);
  const del = (id: string, scope: 'this' | 'future') => C.api('POST', `/api/v1/bill-occurrences/${id}/delete`, { scope, createdByPersonId: C.p2 });
  beforeAll(async () => { C = await createCouple('del', '2000.00'); }, 30_000);

  it('só este mês: some deste mês e os outros continuam', async () => {
    const r = await rule('Revista');
    const nov = await occ(r, '2026-11');
    expect((await del(nov.id, 'this')).status).toBe(200);
    expect(await occ(r, '2026-11')).toBeUndefined();
    expect(await occ(r, '2026-12')).toBeTruthy();
    expect(await occ(r, '2026-10')).toBeTruthy();
  });

  it('daqui em diante: para a recorrência e preserva o mês pago', async () => {
    const r = await rule('Academia antiga');
    const oct = await occ(r, '2026-10');
    await C.api('POST', `/api/v1/bill-occurrences/${oct.id}/pay`, { date: '2026-10-15', amount: '100.00', accountId: C.cashId, createdByPersonId: C.p1 });
    const nov = await occ(r, '2026-11');
    const res = await del(nov.id, 'future');
    expect(res.body.ruleDeleted).toBe(false);
    expect(await occ(r, '2026-11')).toBeUndefined();
    expect(await occ(r, '2027-03')).toBeUndefined(); // não volta a ser gerada
    expect((await occ(r, '2026-10')).status).toBe('paid'); // histórico intacto
    expect((await C.api('GET', '/api/v1/dashboard?month=2026-10')).body.expense).toBe('100.00');
  });

  it('desde o primeiro mês: a conta fixa some da lista de regras', async () => {
    const r = await rule('Assinatura cancelada', '2026-11');
    const nov = await occ(r, '2026-11');
    const res = await del(nov.id, 'future');
    expect(res.body.ruleDeleted).toBe(true);
    const rules = await C.api('GET', '/api/v1/bill-rules');
    expect(rules.body.some((x: { id: string }) => x.id === r)).toBe(false);
    expect(await occ(r, '2026-12')).toBeUndefined();
  });

  it('mês já pago não pode ser excluído (estorne o pagamento)', async () => {
    const r = await rule('Luz paga');
    const sep = await occ(r, '2026-09');
    await C.api('POST', `/api/v1/bill-occurrences/${sep.id}/pay`, { date: '2026-09-15', amount: '100.00', accountId: C.cashId, createdByPersonId: C.p1 });
    expect((await del(sep.id, 'this')).status).toBe(409);
  });

  it('outro casal não exclui', async () => {
    const r = await rule('Água');
    const nov = await occ(r, '2026-11');
    const B = await createCouple('del-b');
    expect((await B.api('POST', `/api/v1/bill-occurrences/${nov.id}/delete`, { scope: 'future', createdByPersonId: B.p1 })).status).toBe(404);
  });
});
