import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await register(form);
      navigate('/dashboard');
    } catch (err) {
      setError(
        err.response?.data?.message || 'Impossible de créer le compte pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="card">
        <h1>Créer un Wallet FinLab</h1>
        <p className="muted">Inscription sécurisée avec création immédiate de votre portefeuille XOF.</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form">
          <label>
            Nom complet
            <input
              type="text"
              name="fullName"
              value={form.fullName}
              onChange={handleChange}
              placeholder="Awa Koné"
              required
            />
          </label>

          <label>
            Adresse email
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              placeholder="awa@example.com"
              required
            />
          </label>

          <label>
            Mot de passe (8+ caractères, lettre + chiffre)
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={handleChange}
              placeholder="••••••••"
              required
            />
          </label>

          <button type="submit" disabled={submitting} className="btn btn-primary btn-full">
            {submitting ? 'Création en cours…' : 'Ouvrir mon compte'}
          </button>
        </form>

        <p className="auth-footer">
          Déjà inscrit ? <Link to="/login">Se connecter</Link>
        </p>
      </div>
    </div>
  );
}