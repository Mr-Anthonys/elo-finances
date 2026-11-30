import Decimal from 'decimal.js';

/**
 * Valores monetários trafegam como string decimal com 2 casas ("1234.56").
 * Toda aritmética usa decimal.js — nunca ponto flutuante binário.
 */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type Money = string;
export const MONEY_MAX = '999999999.99';
export const MONEY_RE = /^-?\d{1,9}(\.\d{1,2})?$/;

export const D = (v: Decimal.Value) => new Decimal(v);

/** Normaliza para string com exatamente 2 casas (arredondamento comercial). */
export function money(v: Decimal.Value): Money {
  return new Decimal(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function add(...vals: Decimal.Value[]): Money {
  return money(vals.reduce<Decimal>((acc, v) => acc.plus(v), new Decimal(0)));
}

export function sub(a: Decimal.Value, ...vals: Decimal.Value[]): Money {
  return money(vals.reduce<Decimal>((acc, v) => acc.minus(v), new Decimal(a)));
}

export function mul(a: Decimal.Value, b: Decimal.Value): Money {
  return money(new Decimal(a).times(b));
}

export const cmp = (a: Decimal.Value, b: Decimal.Value) => new Decimal(a).comparedTo(b);
export const isPositive = (v: Decimal.Value) => new Decimal(v).greaterThan(0);
export const isNegative = (v: Decimal.Value) => new Decimal(v).lessThan(0);
export const isZero = (v: Decimal.Value) => new Decimal(v).isZero();
export const max = (...v: Decimal.Value[]) => money(Decimal.max(...v));
export const min = (...v: Decimal.Value[]) => money(Decimal.min(...v));

/** Percentual inteiro 0..100 (para barras de progresso), sem passar de 100. */
export function percent(part: Decimal.Value, whole: Decimal.Value): number {
  const w = new Decimal(whole);
  if (w.lessThanOrEqualTo(0)) return 0;
  const p = new Decimal(part).dividedBy(w).times(100);
  return Math.max(0, Math.min(100, p.toDecimalPlaces(0, Decimal.ROUND_FLOOR).toNumber()));
}

/**
 * Converte o que o usuário digitou ("1.234,56", "1234,5", "1234.56") em Money.
 * Retorna null quando o texto não é um valor válido.
 */
export function parseUserMoney(input: string): Money | null {
  const raw = input.trim().replace(/\s|R\$/g, '');
  if (!raw) return null;
  let normalized: string;
  if (raw.includes(',')) normalized = raw.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) normalized = raw.replace(/\./g, '');
  else normalized = raw;
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const m = money(normalized);
  return MONEY_RE.test(m) ? m : null;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** Formata para exibição. Usa Number apenas na formatação final (2 casas já garantidas). */
export function formatBRL(v: Decimal.Value | null | undefined): string {
  if (v === null || v === undefined || v === '') return brl.format(0);
  return brl.format(new Decimal(v).toDecimalPlaces(2).toNumber());
}

/** Valor para CSV no padrão brasileiro: "1234,56". */
export function moneyCsv(v: Decimal.Value): string {
  return money(v).replace('.', ',');
}
