import { Navigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  // Attend la réponse de /api/auth/me avant de décider de rediriger vers /login
  if (loading) {
    return (
      <div className="page-center">
        <p className="muted">Chargement de votre session FinLab…</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}