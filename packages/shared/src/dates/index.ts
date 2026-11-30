/**
 * Datas financeiras são strings ISO `YYYY-MM-DD` (tipo `date` no Postgres) e
 * competências são `YYYY-MM`. Toda a aritmética é feita em UTC sobre datas
 * "puras" para não sofrer com horário de verão/fuso. O "hoje" de produção é
 * sempre calculado com o relógio real no fuso do casal.
 */

export type ISODate = string; // YYYY-MM-DD
export type YearMonth = string; // YYYY-MM

export const DEFAULT_TZ = 'America/Sao_Paulo';
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const isYearMonth = (s: unknown): s is YearMonth => typeof s === 'string' && YM_RE.test(s);

/** Data de hoje no fuso informado, a partir do relógio real (ou de `now` em testes). */
export function todayIn(tz: string = DEFAULT_TZ, now: Date = new Date()): ISODate {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const currentMonthIn = (tz: string = DEFAULT_TZ, now: Date = new Date()): YearMonth => todayIn(tz, now).slice(0, 7);

const toUTC = (iso: ISODate) => new Date(`${iso}T00:00:00Z`);
const fromUTC = (d: Date): ISODate => d.toISOString().slice(0, 10);

export function addDays(iso: ISODate, days: number): ISODate {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUTC(d);
}

export function daysInMonth(ym: YearMonth): number {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addMonths(ym: YearMonth, n: number): YearMonth {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Intervalo real do mês: [start, endExclusive). Nada de "dia 31" artificial. */
export function monthRange(ym: YearMonth): { start: ISODate; end: ISODate; endExclusive: ISODate } {
  const start = `${ym}-01`;
  return { start, end: `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`, endExclusive: `${addMonths(ym, 1)}-01` };
}

/** Vencimento no dia escolhido, ajustado ao último dia em meses mais curtos (29/30/31). */
export function clampDay(ym: YearMonth, day: number): ISODate {
  const d = Math.min(Math.max(1, Math.trunc(day)), daysInMonth(ym));
  return `${ym}-${String(d).padStart(2, '0')}`;
}

/** 0 = domingo … 6 = sábado */
export const weekday = (iso: ISODate) => toUTC(iso).getUTCDay();

export const monthOf = (iso: ISODate): YearMonth => iso.slice(0, 7);
export const competenceDate = (ym: YearMonth): ISODate => `${ym}-01`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function easterSunday(year: number): ISODate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface Holiday {
  date: ISODate;
  name: string;
  scope: 'national' | 'state' | 'municipal' | 'other';
  source: string;
}

export const NATIONAL_CALENDAR_SOURCE =
  'Leis 662/1949, 6.802/1980, 9.093/1995 e 14.759/2023 (feriados nacionais). Carnaval e Corpus Christi são pontos facultativos federais e NÃO são incluídos; cadastre-os como feriado local quando a lei estadual/municipal assim determinar.';

/**
 * Feriados nacionais. A Paixão de Cristo (Sexta-feira Santa) é incluída por ser
 * observada em todo o país (Lei 9.093/1995). Pontos facultativos não entram.
 */
export function nationalHolidays(year: number): Holiday[] {
  const src = NATIONAL_CALENDAR_SOURCE;
  const fixed: Array<[string, string]> = [
    ['01-01', 'Confraternização Universal'],
    ['04-21', 'Tiradentes'],
    ['05-01', 'Dia do Trabalho'],
    ['09-07', 'Independência do Brasil'],
    ['10-12', 'Nossa Senhora Aparecida'],
    ['11-02', 'Finados'],
    ['11-15', 'Proclamação da República'],
    ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'],
    ['12-25', 'Natal'],
  ];
  const list: Holiday[] = fixed.map(([md, name]) => ({ date: `${year}-${md}`, name, scope: 'national', source: src }));
  list.push({ date: addDays(easterSunday(year), -2), name: 'Paixão de Cristo', scope: 'national', source: src });
  return list.sort((x, y) => x.date.localeCompare(y.date));
}

/**
 * N-ésimo dia útil para pagamento de salário (art. 459 §1º CLT; IN MTE):
 * sábado CONTA como dia útil; domingos e feriados aplicáveis são excluídos.
 * `holidays` deve conter feriados nacionais + locais da localidade do casal.
 */
export function nthSalaryBusinessDay(ym: YearMonth, n: number, holidays: Iterable<ISODate>): ISODate {
  const off = new Set(holidays);
  const last = daysInMonth(ym);
  let count = 0;
  for (let day = 1; day <= last; day++) {
    const iso = `${ym}-${String(day).padStart(2, '0')}`;
    if (weekday(iso) === 0 || off.has(iso)) continue;
    count++;
    if (count === n) return iso;
  }
  // Mês sem dias úteis suficientes é impossível na prática; devolve o último dia.
  return `${ym}-${String(last).padStart(2, '0')}`;
}

/** Data-limite padrão: 5º dia útil do mês seguinte à competência. */
export function defaultSalaryDueDate(competence: YearMonth, localHolidays: ISODate[] = []): ISODate {
  const payMonth = addMonths(competence, 1);
  const year = Number(payMonth.slice(0, 4));
  const all = [...nationalHolidays(year).map((h) => h.date), ...localHolidays];
  return nthSalaryBusinessDay(payMonth, 5, all);
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function monthLabel(ym: YearMonth, withYear = true): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return withYear ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1]!;
}

/** "05 nov" / "05/11/2026" */
export function formatDate(iso: ISODate, style: 'short' | 'full' | 'long' = 'short'): string {
  const [y, m, d] = iso.split('-');
  if (style === 'full') return `${d}/${m}/${y}`;
  if (style === 'long') return `${d} de ${MONTHS[Number(m) - 1]}`;
  return `${d} ${MONTHS_SHORT[Number(m) - 1]}`;
}

export const monthShort = (iso: ISODate) => MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]!;
