import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, wallet } = useAuth();

  return (
    <div className="container">
      <div className="card">
        <h1>Bonjour, {user?.fullName}</h1>
        <p className="muted">Email : {user?.email}</p>
        <div className="balance-box">
          <span className="muted">Solde disponible</span>
          <strong className="balance-value">
            {Number(wallet?.balance || 0).toLocaleString('fr-FR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            {wallet?.currency || 'XOF'}
          </strong>
        </div>
      </div>
    </div>
  );
}