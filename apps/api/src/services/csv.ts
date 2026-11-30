import type { TransactionDTO } from '@elo/shared/types';
import { moneyCsv } from '@elo/shared/money';
import { formatDate } from '@elo/shared/dates';

/**
 * CSV para Excel brasileiro: separador ";", vírgula decimal, UTF-8 com BOM, CRLF.
 * Proteção contra injeção de fórmulas: células que começam com = + - @ TAB CR
 * recebem um apóstrofo inicial (OWASP CSV Injection).
 */
export function csvCell(value: string): string {
  const isPlainNumber = /^-?\d+(,\d{1,2})?$/.test(value);
  const safe = !isPlainNumber && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(rows: string[][]): string {
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

export function transactionsCsv(items: TransactionDTO[], personName: (id: string) => string, kindLabel: (k: string) => string): string {
  const header = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Conta de destino', 'Competência', 'Quem incluiu', 'Uso', 'Situação', 'Valor (R$)'];
  const rows = items.map((t) => [
    formatDate(t.date, 'full'),
    kindLabel(t.kind),
    t.description,
    t.categoryName ?? '',
    t.accountName ?? '',
    t.counterAccountName ?? '',
    t.competence ? `${t.competence.slice(5)}/${t.competence.slice(0, 4)}` : '',
    personName(t.createdByPersonId),
    t.scope === 'personal' ? 'Pessoal' : 'Compartilhado',
    t.status === 'reversed' ? 'Estornado' : 'Confirmado',
    // Sinal pelo efeito no disponível: despesa e aporte saem, receita e resgate entram.
    `${t.kind === 'expense' || t.kind === 'contribution' ? '-' : ''}${moneyCsv(t.amount)}`,
  ]);
  return toCsv([header, ...rows]);
}
