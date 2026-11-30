import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useRef } from 'react';
import type {
  AccountDTO, BillOccurrenceDTO, BillRuleDTO, CategoryDTO, DashboardDTO, GoalDTO, InsightDTO, MarketIndicatorDTO, MeDTO,
  Page, PayrollDTO, SalaryContractDTO, TransactionDTO, CardInvoiceDTO, CardPurchaseDTO, CardSummaryDTO,
} from '@elo/shared/types';
import type { Holiday } from '@elo/shared/dates';
import { api, newKey } from '../lib/api';

const qs = (params: Record<string, string | number | undefined | null>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== 'all') s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
};

export const useMe = (enabled = true) => useQuery({ queryKey: ['me'], queryFn: () => api<MeDTO>('GET', '/me'), enabled, staleTime: 60_000 });

export type DashboardData = DashboardDTO & { upcomingCount: number; upcomingInvoices: CardInvoiceDTO[] };
export const useDashboard = (month: string, person: string | null) =>
  useQuery({ queryKey: ['fin', 'dashboard', month, person], queryFn: () => api<DashboardData>('GET', `/dashboard${qs({ month, person })}`), placeholderData: keepPreviousData });

export interface TxFilters { month?: string; kind?: string; person?: string | null; search?: string; status?: string; page?: number; pageSize?: number; accountId?: string }
export const useTransactions = (f: TxFilters) =>
  useQuery({ queryKey: ['fin', 'transactions', f], queryFn: () => api<Page<TransactionDTO>>('GET', `/transactions${qs({ ...f })}`), placeholderData: keepPreviousData });

export interface AccountsData { items: AccountDTO[]; totals: { available: string; invested: string; tracked: string; netContributed: string; allocated: string; cardDebt: string } }
export const useAccounts = (archived = false) => useQuery({ queryKey: ['fin', 'accounts', archived], queryFn: () => api<AccountsData>('GET', `/accounts${archived ? '?archived=true' : ''}`) });
export const useAccountHistory = (id: string | null) =>
  useQuery({ queryKey: ['fin', 'account-history', id], queryFn: () => api<Array<TransactionDTO & { marketValue: string | null }>>('GET', `/accounts/${id}/history`), enabled: !!id });

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<CategoryDTO[]>('GET', '/categories'), staleTime: 5 * 60_000 });

export interface BillsData { month: string; items: BillOccurrenceDTO[]; overdueFromPrevious: BillOccurrenceDTO[]; totals: { committed: string; pending: string; paid: string; counts: { total: number; pending: number; paid: number } } }
export const useBills = (month: string, person: string | null) =>
  useQuery({ queryKey: ['fin', 'bills', month, person], queryFn: () => api<BillsData>('GET', `/bills${qs({ month, person })}`), placeholderData: keepPreviousData });
export const useBillRules = () => useQuery({ queryKey: ['fin', 'bill-rules'], queryFn: () => api<BillRuleDTO[]>('GET', '/bill-rules') });

export const useContracts = () => useQuery({ queryKey: ['fin', 'contracts'], queryFn: () => api<SalaryContractDTO[]>('GET', '/salary-contracts') });
export const usePayrolls = (from?: string, to?: string) =>
  useQuery({ queryKey: ['fin', 'payrolls', from, to], queryFn: () => api<PayrollDTO[]>('GET', `/payrolls${qs({ from, to })}`) });

export const useGoals = (status = 'all') => useQuery({ queryKey: ['fin', 'goals', status], queryFn: () => api<GoalDTO[]>('GET', `/goals${qs({ status })}`) });

export interface InsightsData { generatedAt: string; context: { today: string; monthsUsed: string[]; transactionCount: number; note: string }; insights: InsightDTO[]; market: MarketIndicatorDTO[] }
export const useInsights = () => useQuery({ queryKey: ['fin', 'insights'], queryFn: () => api<InsightsData>('GET', '/insights') });

export const useHolidays = (year: number) =>
  useQuery({ queryKey: ['holidays', year], queryFn: () => api<{ national: Holiday[]; local: Array<{ id: string; date: string; name: string; scope: string }> }>('GET', `/holidays?year=${year}`) });

/**
 * Mutação financeira: gera a chave de idempotência uma vez por tentativa de
 * envio (clique duplo e retry reutilizam a mesma) e, ao concluir, invalida
 * todos os dados financeiros (totais, listas, dashboard, insights).
 */
export function useFinancialMutation<TVars, TRes = unknown>(fn: (vars: TVars, key: string) => Promise<TRes>) {
  const qc = useQueryClient();
  const keyRef = useRef<string | null>(null);
  const m = useMutation({
    mutationFn: (vars: TVars) => {
      keyRef.current ??= newKey();
      return fn(vars, keyRef.current);
    },
    onSuccess: async () => {
      keyRef.current = null;
      await Promise.all([qc.invalidateQueries({ queryKey: ['fin'] }), qc.invalidateQueries({ queryKey: ['me'] })]);
    },
    onError: (err: unknown) => {
      // Erros definitivos (validação/conflito) liberam nova chave; falha de rede mantém a mesma para o retry.
      const status = (err as { status?: number }).status ?? 0;
      if (status !== 0 && status < 500) keyRef.current = null;
    },
  });
  return m;
}

// ---------- Cartões ----------
export const useCards = () => useQuery({ queryKey: ['fin', 'cards'], queryFn: () => api<{ items: CardSummaryDTO[] }>('GET', '/cards') });
export const useCardInvoices = (cardId: string | null) =>
  useQuery({ queryKey: ['fin', 'card-invoices', cardId], queryFn: () => api<CardInvoiceDTO[]>('GET', `/cards/${cardId}/invoices`), enabled: !!cardId });
export const useInvoicesRange = (from: string, to: string) =>
  useQuery({ queryKey: ['fin', 'invoices', from, to], queryFn: () => api<CardInvoiceDTO[]>('GET', `/cards/invoices?from=${from}&to=${to}`) });
export const useInvoiceItems = (cardId: string | null, month: string | null) =>
  useQuery({ queryKey: ['fin', 'invoice-items', cardId, month], queryFn: () => api<TransactionDTO[]>('GET', `/cards/${cardId}/invoices/${month}/items`), enabled: !!cardId && !!month });
export const useCardPurchases = (cardId?: string) =>
  useQuery({ queryKey: ['fin', 'card-purchases', cardId ?? 'all'], queryFn: () => api<CardPurchaseDTO[]>('GET', `/cards/purchases${cardId ? `?cardId=${cardId}` : ''}`) });

export interface PurchaseInstallments {
  purchase: CardPurchaseDTO;
  currentInvoice: { month: string; closing: string; due: string };
  items: Array<TransactionDTO & { anticipable: boolean }>;
}
export const usePurchaseInstallments = (id: string | null) =>
  useQuery({ queryKey: ['fin', 'purchase-installments', id], queryFn: () => api<PurchaseInstallments>('GET', `/cards/purchases/${id}/installments`), enabled: !!id });
