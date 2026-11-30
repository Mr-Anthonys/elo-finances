import { useEffect, useState } from 'react';
import { monthLabel } from '@elo/shared/dates';
import { useTransactions } from '../../hooks/queries';
import { download } from '../../lib/api';
import { useToast } from '../../app/toast';
import { PageHeading, useView } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { ErrorState, LoadingState } from '../../components/ui';
import { TransactionTable } from './TransactionTable';
import { TransactionModal } from './TransactionModal';

export function TransactionsPage() {
  const { month, person } = useView();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const pageSize = 20;

  useEffect(() => { const t = setTimeout(() => setDebounced(search), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [month, person, debounced, kind, status]);

  const filters = { month, person, search: debounced || undefined, kind, status, page, pageSize };
  const q = useTransactions(filters);
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / pageSize)) : 1;

  const exportCsv = async () => {
    const s = new URLSearchParams({ month, kind, status });
    if (person) s.set('person', person);
    if (debounced) s.set('search', debounced);
    try { await download(`/exports/transactions.csv?${s}`, `Elo_Lancamentos_${month}.csv`); toast('CSV preparado com os lançamentos filtrados.'); }
    catch { toast('Não foi possível exportar agora.'); }
  };

  return (
    <>
      <PageHeading title="Cada movimento conta." subtitle="Receitas, despesas e aportes, com a participação de cada um." people
        action={<button type="button" className="button primary" onClick={() => setAdding(true)}><Icon name="plus" />Novo lançamento</button>} />
      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por descrição ou categoria" aria-label="Buscar lançamentos" />
        </div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo do lançamento">
          <option value="all">Todos os tipos</option><option value="income">Receitas</option><option value="expense">Despesas</option>
          <option value="contribution">Aportes</option><option value="redemption">Resgates</option><option value="transfer">Transferências</option>
          <option value="valuation">Reavaliações</option><option value="opening_balance">Saldos iniciais</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação">
          <option value="active">Confirmados</option><option value="reversed">Estornados</option><option value="all">Todos</option>
        </select>
        <button type="button" className="button secondary" onClick={() => void exportCsv()}><Icon name="download" />Exportar CSV</button>
      </div>
      <section className="card section-card table-card">
        {q.isLoading ? <LoadingState /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
          <>
            <TransactionTable items={q.data!.items} onAdd={() => setAdding(true)} />
            <div className="table-caption">
              <span>{q.data!.total} movimento{q.data!.total === 1 ? '' : 's'} em {monthLabel(month)}</span>
              <span>Aportes e resgates são movimentações da carteira, não despesas nem receitas.</span>
            </div>
            {pages > 1 && (
              <nav className="pagination" aria-label="Paginação">
                <button type="button" className="button secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</button>
                <span>Página {page} de {pages}</span>
                <button type="button" className="button secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Próxima</button>
              </nav>
            )}
          </>
        )}
      </section>
      {adding && <TransactionModal onClose={() => setAdding(false)} defaultDate={undefined} />}
    </>
  );
}
