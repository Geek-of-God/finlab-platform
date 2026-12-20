import { useCallback, useEffect, useState } from 'react';
import apiClient from '../api/client';

function formatAmount(value, currency = 'XOF') {
  return `${Number(value || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export default function TransactionsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  const [type, setType] = useState('');
  const [direction, setDirection] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (type) params.type = type;
      if (direction) params.direction = direction;

      const { data } = await apiClient.get('/api/wallet/transactions', { params });
      setItems(data.items || []);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de charger l’historique.');
    } finally {
      setLoading(false);
    }
  }, [page, type, direction]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  function handleFilterChange(setter) {
    return (e) => {
      setter(e.target.value);
      setPage(1); // Revient toujours page 1 quand un filtre change
    };
  }

  return (
    <div className="container">
      <div className="card">
        <div className="card-header-row">
          <div>
            <h1>Historique des transactions</h1>
            <p className="muted">
              {pagination.totalItems} opération(s) trouvée(s)
            </p>
          </div>

          <div className="filters-row">
            <select value={type} onChange={handleFilterChange(setType)}>
              <option value="">Tous les types</option>
              <option value="deposit">Dépôts</option>
              <option value="withdraw">Retraits</option>
              <option value="transfer">Transferts</option>
            </select>

            <select value={direction} onChange={handleFilterChange(setDirection)}>
              <option value="">Entrées & Sorties</option>
              <option value="in">Entrées (+)</option>
              <option value="out">Sorties (-)</option>
            </select>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <p className="muted">Chargement des transactions…</p>
        ) : items.length === 0 ? (
          <p className="muted">Aucune transaction ne correspond à ces filtres.</p>
        ) : (
          <div className="tx-list">
            {items.map((tx) => {
              const isIn = tx.directionForUser === 'IN';
              return (
                <div key={tx.id} className="tx-row">
                  <div>
                    <div className="tx-title">
                      <span className="tx-type">{tx.type.toUpperCase()}</span>
                      <span className="muted">{tx.reference}</span>
                      <span className="status-pill">{tx.status}</span>
                    </div>
                    {tx.description && <div className="tx-desc">{tx.description}</div>}
                    <div className="tx-date">
                      {new Date(tx.createdAt).toLocaleString('fr-FR')}
                    </div>
                  </div>
                  <strong className={isIn ? 'amount-in' : 'amount-out'}>
                    {isIn ? '+' : '-'} {formatAmount(tx.amount, tx.currency)}
                  </strong>
                </div>
              );
            })}
          </div>
        )}

        <div className="pagination-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            ← Précédent
          </button>
          <span className="muted">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Suivant →
          </button>
        </div>
      </div>
    </div>
  );
}