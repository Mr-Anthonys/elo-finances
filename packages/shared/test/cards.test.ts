import { describe, expect, it } from 'vitest';
import { firstInvoice, installmentPlan, invoiceDates, invoiceStatus, splitInstallments } from '../src/cards/index.js';

describe('datas da fatura', () => {
  it('fechamento antes do vencimento no mesmo mês', () => {
    expect(invoiceDates('2026-12', 3, 10)).toEqual({ month: '2026-12', closing: '2026-12-03', due: '2026-12-10' });
  });
  it('fechamento no mês anterior quando o dia é maior que o vencimento', () => {
    expect(invoiceDates('2026-12', 25, 5)).toEqual({ month: '2026-12', closing: '2026-11-25', due: '2026-12-05' });
  });
  it('dias 29/30/31 ajustados em meses curtos', () => {
    expect(invoiceDates('2027-02', 30, 10)).toEqual({ month: '2027-02', closing: '2027-01-30', due: '2027-02-10' });
    expect(invoiceDates('2027-03', 30, 5)).toEqual({ month: '2027-03', closing: '2027-02-28', due: '2027-03-05' });
    expect(invoiceDates('2028-02', 20, 31).due).toBe('2028-02-29');
  });
});

describe('em qual fatura a compra cai', () => {
  it('antes do fechamento → fatura deste ciclo', () => {
    expect(firstInvoice('2026-12-02', 3, 10).month).toBe('2026-12');
  });
  it('no dia do fechamento → próxima fatura (melhor dia de compra)', () => {
    expect(firstInvoice('2026-12-03', 3, 10).month).toBe('2027-01');
  });
  it('depois do fechamento → próxima fatura', () => {
    expect(firstInvoice('2026-11-30', 3, 10)).toEqual({ month: '2026-12', closing: '2026-12-03', due: '2026-12-10' });
  });
  it('fechamento no mês anterior ao vencimento', () => {
    expect(firstInvoice('2026-11-20', 25, 5).month).toBe('2026-12'); // fecha 25/11, vence 05/12
    expect(firstInvoice('2026-11-25', 25, 5).month).toBe('2027-01');
  });
  it('virada de ano', () => {
    expect(firstInvoice('2026-12-28', 25, 5).month).toBe('2027-02'); // fecha 25/12 já passou → fatura que fecha 25/01 vence 05/02
  });
});

describe('parcelas', () => {
  it('centavos sobram na primeira parcela e a soma fecha', () => {
    expect(splitInstallments('100.00', 3)).toEqual(['33.34', '33.33', '33.33']);
    expect(splitInstallments('1200.00', 3)).toEqual(['400.00', '400.00', '400.00']);
    expect(splitInstallments('0.05', 2)).toEqual(['0.03', '0.02']);
  });
  it('cada parcela vai para uma fatura seguida', () => {
    const plan = installmentPlan('2026-11-30', '1000.00', 3, 3, 10);
    expect(plan.map((p) => `${p.number}:${p.amount}:${p.invoice.due}`)).toEqual([
      '1:333.34:2026-12-10', '2:333.33:2027-01-10', '3:333.33:2027-02-10',
    ]);
  });
});

describe('situação da fatura', () => {
  const d = invoiceDates('2026-12', 3, 10);
  it('aberta, fechada, vencida, paga e parcial', () => {
    expect(invoiceStatus(d, '100', '0', '2026-11-30')).toBe('aberta');
    expect(invoiceStatus(d, '100', '0', '2026-12-05')).toBe('fechada');
    expect(invoiceStatus(d, '100', '0', '2026-12-11')).toBe('vencida');
    expect(invoiceStatus(d, '100', '40', '2026-12-11')).toBe('parcial');
    expect(invoiceStatus(d, '100', '100', '2026-12-11')).toBe('paga');
    expect(invoiceStatus(d, '0', '0', '2026-12-11')).toBe('sem_lancamentos');
  });
});
