import axios from 'axios';
import { useAuthStore } from '../store/authStore.js';
import { usePlatformStore } from '../store/platformStore.js';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true,
  timeout: 15000,
});

// Attach access token
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = null;

// Auto-refresh on 401, handle 503 platform mode responses
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;

    // Handle platform mode 503 responses — update store so UI reacts
    if (err.response?.status === 503) {
      const code = err.response.data?.error?.code;
      if (code === 'MAINTENANCE_MODE') {
        usePlatformStore.getState().setStatus({
          maintenance: { enabled: true, message: err.response.data.error.details?.message },
          registrationFreeze: usePlatformStore.getState().registrationFreeze,
          emergencyLockdown: usePlatformStore.getState().emergencyLockdown,
        });
        // Redirect to maintenance page if not already there
        if (window.location.pathname !== '/maintenance') {
          window.location.href = '/maintenance';
        }
      } else if (code === 'EMERGENCY_LOCKDOWN') {
        usePlatformStore.getState().setStatus({
          maintenance: usePlatformStore.getState().maintenance,
          registrationFreeze: usePlatformStore.getState().registrationFreeze,
          emergencyLockdown: { enabled: true, message: err.response.data.error.details?.message },
        });
      } else if (code === 'REGISTRATION_FREEZE') {
        usePlatformStore.getState().setStatus({
          maintenance: usePlatformStore.getState().maintenance,
          registrationFreeze: { enabled: true, message: err.response.data.error.details?.message },
          emergencyLockdown: usePlatformStore.getState().emergencyLockdown,
        });
      }
      return Promise.reject(err);
    }

    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;
      if (!refreshing) {
        refreshing = api.post('/auth/refresh')
          .then((r) => {
            useAuthStore.getState().setAccessToken(r.data.data.accessToken);
            refreshing = null;
          })
          .catch(() => {
            useAuthStore.getState().logout();
            refreshing = null;
          });
      }
      await refreshing;
      const token = useAuthStore.getState().accessToken;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
    }
    return Promise.reject(err);
  }
);

export default api;
