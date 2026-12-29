import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const STORAGE_KEYS = {
  ACCESS: 'finlab_access_token',
  REFRESH: 'finlab_refresh_token',
};

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(STORAGE_KEYS.ACCESS),
    refreshToken: localStorage.getItem(STORAGE_KEYS.REFRESH),
  };
}

export function setStoredTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(STORAGE_KEYS.ACCESS, accessToken);
  if (refreshToken) localStorage.setItem(STORAGE_KEYS.REFRESH, refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem(STORAGE_KEYS.ACCESS);
  localStorage.removeItem(STORAGE_KEYS.REFRESH);
}

const apiClient = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Interceptor BEFORE each request: inject the Bearer token if the user is logged in
apiClient.interceptors.request.use((config) => {
  const { accessToken } = getStoredTokens();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Shared lock: prevents 2 expired requests from calling /refresh at the same time
// (otherwise the back end would detect refresh token reuse and cut off the session).
let refreshPromise = null;

// Interceptor AFTER the response: when a 401 (expired token) is received, attempt a silent refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthRoute =
      url.includes('/api/auth/login') ||
      url.includes('/api/auth/register') ||
      url.includes('/api/auth/refresh');

    if (status === 401 && !isAuthRoute && !originalRequest._retry) {
      const { refreshToken } = getStoredTokens();
      if (!refreshToken) {
        clearStoredTokens();
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_URL}/api/auth/refresh`, { refreshToken })
            .then((res) => {
              setStoredTokens(res.data);
              return res.data.accessToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newAccessToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        clearStoredTokens();
        window.dispatchEvent(new Event('finlab:session-expired'));
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;