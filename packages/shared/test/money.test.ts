import { describe, expect, it } from 'vitest';
import { add, sub, money, parseUserMoney, percent, moneyCsv } from '../src/money/index.js';

describe('money', () => {
  it('soma sem erro de ponto flutuante', () => {
    expect(add('0.1', '0.2')).toBe('0.30');
    expect(add('2900.00', '14300.00')).toBe('17200.00');
    expect(sub('17200.00', '6780.00', '2000.00')).toBe('8420.00');
  });
  it('arredonda meio para cima', () => {
    expect(money('1.005')).toBe('1.01');
    expect(money('2.675')).toBe('2.68');
  });
  it('interpreta valores digitados no padrão brasileiro', () => {
    expect(parseUserMoney('1.234,56')).toBe('1234.56');
    expect(parseUserMoney('R$ 10,5')).toBe('10.50');
    expect(parseUserMoney('1234.56')).toBe('1234.56');
    expect(parseUserMoney('1.234')).toBe('1234.00');
    expect(parseUserMoney('abc')).toBeNull();
    expect(parseUserMoney('1,234')).toBeNull();
  });
  it('percentual limitado a 0..100', () => {
    expect(percent('10500', '15000')).toBe(70);
    expect(percent('20000', '15000')).toBe(100);
    expect(percent('1', '0')).toBe(0);
  });
  it('CSV com vírgula decimal e centavos', () => {
    expect(moneyCsv('1234.5')).toBe('1234,50');
  });
});
