import { useEffect } from 'react';
import { usePlatformStore } from '../store/platformStore.js';
import api from '../api/client.js';

/**
 * Fetches platform operational status on app load and every 60 seconds.
 * This ensures the frontend reflects mode changes (e.g. after maintenance is lifted).
 */
export function usePlatformStatus() {
  const { setStatus, setError } = usePlatformStore();

  useEffect(() => {
    let cancelled = false;

    async function fetchStatus() {
      try {
        const r = await api.get('/platform/status');
        if (!cancelled) setStatus(r.data.data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }

    fetchStatus();

    // Re-fetch every 60 seconds to pick up mode changes
    const interval = setInterval(fetchStatus, 60000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [setStatus, setError]);
}

/**
 * Force refetch platform status (used after SUPER_ADMIN toggles a mode).
 */
export async function refreshPlatformStatus() {
  try {
    const r = await api.get('/platform/status');
    usePlatformStore.getState().setStatus(r.data.data);
  } catch {
    // Silent fail — status will be re-fetched on next interval
  }
}
