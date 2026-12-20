import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiClient, {
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [wallet, setWallet] = useState(null);
  // loading reste true tant qu'on n'a pas vérifié si un token déjà stocké est encore valide
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setUser(null);
      setWallet(null);
      setLoading(false);
      return;
    }

    try {
      const { data } = await apiClient.get('/api/auth/me');
      setUser(data.user);
      setWallet(data.wallet);
    } catch {
      clearStoredTokens();
      setUser(null);
      setWallet(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();

    const handleExpired = () => {
      setUser(null);
      setWallet(null);
    };

    window.addEventListener('finlab:session-expired', handleExpired);
    return () => window.removeEventListener('finlab:session-expired', handleExpired);
  }, [refreshProfile]);

  async function register({ fullName, email, password }) {
    const { data } = await apiClient.post('/api/auth/register', {
      fullName,
      email,
      password,
    });
    setStoredTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setUser(data.user);
    setWallet(data.wallet);
    return data;
  }

  async function login({ email, password }) {
    const { data } = await apiClient.post('/api/auth/login', {
      email,
      password,
    });
    setStoredTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setUser(data.user);
    setWallet(data.wallet);
    return data;
  }

  async function logout() {
    try {
      await apiClient.post('/api/auth/logout');
    } catch {
      // Même si le serveur renvoie une erreur, on nettoie toujours le navigateur
    } finally {
      clearStoredTokens();
      setUser(null);
      setWallet(null);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        wallet,
        setWallet,
        loading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Hook personnalisé : évite d'importer AuthContext + useContext dans chaque composant
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  }
  return ctx;
}