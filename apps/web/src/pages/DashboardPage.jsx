import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `finlab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatAmount(value, currency = 'XOF') {
  return `${Number(value || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export default function DashboardPage() {
  const { user, wallet, setWallet, refreshProfile } = useAuth();

  const [operationType, setOperationType] = useState('deposit');
  const [amount, setAmount] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [description, setDescription] = useState('');

  // La clé d'idempotence reste la MÊME tant que l'opération n'a pas réussi
  // ou que l'utilisateur n'a pas modifié les paramètres (protège en cas de retry réseau).
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const [recentTx, setRecentTx] = useState([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchRecentTransactions = useCallback(async () => {
    setLoadingTx(true);
    try {
      const { data } = await apiClient.get('/api/wallet/transactions?page=1&limit=5');
      setRecentTx(data.items || []);
    } catch {
      // Erreur silencieuse ici : le solde reste visible
    } finally {
      setLoadingTx(false);
    }
  }, []);

  useEffect(() => {
    fetchRecentTransactions();
  }, [fetchRecentTransactions]);

  function switchOperation(nextType) {
    setOperationType(nextType);
    setError('');
    setSuccess('');
    setIdempotencyKey(createIdempotencyKey());
  }

  function handleFieldChange(setter) {
    return (e) => {
      setter(e.target.value);
      setIdempotencyKey(createIdempotencyKey());
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);

    try {
      const endpoint = `/api/wallet/${operationType}`;
      const payload =
        operationType === 'transfer'
          ? { recipientEmail, amount, description }
          : { amount, description };

      const { data } = await apiClient.post(endpoint, payload, {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      });

      setWallet(data.wallet);
      setSuccess(
        data.idempotentReplay
          ? `Rejeu idempotent détecté (${data.transaction.reference}) : aucun double mouvement.`
          : `Opération réussie (${data.transaction.reference}) — ${formatAmount(
              data.transaction.amount,
              data.transaction.currency
            )}`
      );

      // Réinitialise le formulaire et génère une nouvelle clé pour la prochaine opération
      setAmount('');
      setDescription('');
      if (operationType === 'transfer') setRecipientEmail('');
      setIdempotencyKey(createIdempotencyKey());

      fetchRecentTransactions();
    } catch (err) {
      setError(
        err.response?.data?.message || 'Erreur réseau. Tu peux réessayer sans risque de double débit.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container">
      <div className="card">
        <div className="card-header-row">
          <div>
            <h1>Bonjour, {user?.fullName}</h1>
            <p className="muted">{user?.email}</p>
          </div>
          <button type="button" onClick={refreshProfile} className="btn btn-secondary">
            Actualiser
          </button>
        </div>

        <div className="balance-box">
          <span className="muted">Solde disponible</span>
          <strong className="balance-value">
            {formatAmount(wallet?.balance, wallet?.currency)}
          </strong>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Nouvelle opération</h2>

          <div className="tab-group">
            <button
              type="button"
              className={`tab-btn ${operationType === 'deposit' ? 'active' : ''}`}
              onClick={() => switchOperation('deposit')}
            >
              Dépôt
            </button>
            <button
              type="button"
              className={`tab-btn ${operationType === 'withdraw' ? 'active' : ''}`}
              onClick={() => switchOperation('withdraw')}
            >
              Retrait
            </button>
            <button
              type="button"
              className={`tab-btn ${operationType === 'transfer' ? 'active' : ''}`}
              onClick={() => switchOperation('transfer')}
            >
              Transfert
            </button>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <form onSubmit={handleSubmit} className="form">
            {operationType === 'transfer' && (
              <label>
                Email du destinataire
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={handleFieldChange(setRecipientEmail)}
                  placeholder="bob@example.com"
                  required
                />
              </label>
            )}

            <label>
              Montant ({wallet?.currency || 'XOF'})
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={handleFieldChange(setAmount)}
                placeholder="1500.00"
                required
              />
            </label>

            <label>
              Description (optionnel)
              <input
                type="text"
                maxLength={255}
                value={description}
                onChange={handleFieldChange(setDescription)}
                placeholder="Ex: Paiement facture"
              />
            </label>

            <p className="idempotency-hint">
              Idempotency-Key active : <code>{idempotencyKey}</code>
            </p>

            <button type="submit" disabled={submitting} className="btn btn-primary btn-full">
              {submitting ? 'Traitement atomique…' : 'Valider l’opération'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-header-row">
            <h2>Dernières transactions</h2>
            <Link to="/transactions">Voir tout →</Link>
          </div>

          {loadingTx ? (
            <p className="muted">Chargement…</p>
          ) : recentTx.length === 0 ? (
            <p className="muted">Aucune transaction pour le moment.</p>
          ) : (
            <div className="tx-list">
              {recentTx.map((tx) => {
                const isIn = tx.directionForUser === 'IN';
                return (
                  <div key={tx.id} className="tx-row">
                    <div>
                      <div className="tx-title">
                        <span className="tx-type">{tx.type.toUpperCase()}</span>
                        <span className="muted">{tx.reference}</span>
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
        </section>
      </div>
    </div>
  );
}