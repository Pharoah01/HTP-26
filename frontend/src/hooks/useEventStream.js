import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store/authStore.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

// Per-event stream (ops dashboard, admin attendance) 
export function useEventStream(eventId) {
  const { accessToken } = useAuthStore();
  const [stats, setStats] = useState(null);
  const [connected, setConnected] = useState(false);
  const esRef = useRef(null);

  useEffect(() => {
    if (!eventId || !accessToken) return;
    const url = `${API_BASE}/stream/event/${eventId}?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    esRef.current = es;

    const statsHandler = (e) => {
      try { setStats(JSON.parse(e.data)); } catch { /* ignore malformed */ }
    };
    es.addEventListener('stats', statsHandler);

    es.onopen = () => setConnected(true);
    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.removeEventListener('stats', statsHandler);
      es.close();
      esRef.current = null;
      setConnected(false);
    };
  }, [eventId, accessToken]);

  return { stats, connected };
}

// Platform-wide stream (admin dashboard) 
export function usePlatformStream() {
  const { accessToken } = useAuthStore();
  const [stats, setStats] = useState(null);
  const [connected, setConnected] = useState(false);
  const esRef = useRef(null);

  useEffect(() => {
    if (!accessToken) return;

    const url = `${API_BASE}/stream/platform?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    esRef.current = es;

    const statsHandler = (e) => {
      try { setStats(JSON.parse(e.data)); } catch { /* ignore */ }
    };
    es.addEventListener('stats', statsHandler);

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    return () => {
      es.removeEventListener('stats', statsHandler);
      es.close();
      esRef.current = null;
      setConnected(false);
    };
  }, [accessToken]);

  return { stats, connected };
}
