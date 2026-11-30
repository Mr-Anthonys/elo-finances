import { describe, expect, it } from 'vitest';
import { clampDay, monthRange, addMonths, easterSunday, nationalHolidays, nthSalaryBusinessDay, defaultSalaryDueDate, todayIn, isISODate } from '../src/dates/index.js';

describe('datas', () => {
  it('ajusta dias 29/30/31 ao último dia do mês', () => {
    expect(clampDay('2026-02', 31)).toBe('2026-02-28');
    expect(clampDay('2028-02', 31)).toBe('2028-02-29'); // bissexto
    expect(clampDay('2028-02', 29)).toBe('2028-02-29');
    expect(clampDay('2026-02', 29)).toBe('2026-02-28');
    expect(clampDay('2026-04', 31)).toBe('2026-04-30');
    expect(clampDay('2026-04', 30)).toBe('2026-04-30');
    expect(clampDay('2026-01', 28)).toBe('2026-01-28');
  });
  it('usa intervalos reais de mês', () => {
    expect(monthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28', endExclusive: '2026-03-01' });
    expect(monthRange('2026-12').endExclusive).toBe('2027-01-01');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
  it('calcula a Páscoa e a Paixão de Cristo', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(nationalHolidays(2026).map((h) => h.date)).toContain('2026-04-03');
    expect(nationalHolidays(2026).map((h) => h.date)).toContain('2026-11-20');
  });
  it('valida datas ISO', () => {
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2028-02-29')).toBe(true);
  });
  it('hoje respeita o fuso de São Paulo', () => {
    // 02:00 UTC de 1º/12 ainda é 30/11 em São Paulo (UTC-3)
    expect(todayIn('America/Sao_Paulo', new Date('2026-12-01T02:00:00Z'))).toBe('2026-11-30');
  });
});

describe('5º dia útil salarial (sábado conta)', () => {
  it('competência novembro/2026 → dezembro/2026', () => {
    // dez/2026: 1 ter, 2 qua, 3 qui, 4 sex, 5 sáb → 5º dia útil = sábado 05
    expect(defaultSalaryDueDate('2026-11')).toBe('2026-12-05');
  });
  it('competência dezembro paga no ano seguinte, exclui domingo e feriado nacional', () => {
    // jan/2027: 1 sex (feriado), 2 sáb, 3 dom, 4 seg, 5 ter, 6 qua, 7 qui → 2,4,5,6,7
    expect(defaultSalaryDueDate('2026-12')).toBe('2027-01-07');
  });
  it('considera feriado local cadastrado', () => {
    expect(defaultSalaryDueDate('2026-12', ['2027-01-04'])).toBe('2027-01-08');
  });
  it('não usa calendário bancário de segunda a sexta', () => {
    // ago/2026: 1 sáb conta; 2 dom excluído → 1,3,4,5,6
    expect(nthSalaryBusinessDay('2026-08', 5, [])).toBe('2026-08-06');
  });
  it('Sexta-feira Santa (feriado móvel)', () => {
    // abr/2026: 1 qua, 2 qui, 3 sex (feriado), 4 sáb, 5 dom, 6 seg, 7 ter → 1,2,4,6,7
    expect(defaultSalaryDueDate('2026-03')).toBe('2026-04-07');
  });
});
