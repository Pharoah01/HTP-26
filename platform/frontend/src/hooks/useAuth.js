import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore.js';
import { authApi } from '../api/index.js';

export function useAuth() {
  const { user, accessToken, isLoading, login, logout, setLoading } = useAuthStore();

  useEffect(() => {
    if (user) { setLoading(false); return; }
    if (!accessToken) { setLoading(false); return; }

    authApi.me()
      .then((r) => login(r.data.data.user, accessToken))
      .catch(() => { logout(); })
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line

  return { user, accessToken, isLoading, isAuthenticated: !!user, logout };
}
