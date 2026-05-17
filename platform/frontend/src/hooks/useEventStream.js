/**
 * useEventStream — SSE hook for real-time event stats
 *
 * Usage:
 *   const { stats, connected } = useEventStream(eventId);
 *   const { stats, connected } = usePlatformStream();
 *
 * The hook opens an EventSource connection to the backend SSE endpoint,
 * receives stat updates, and closes cleanly on unmount.
 */

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store/authStore.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

// ── Per-event stream (ops dashboard, admin attendance) ────────────────────────
export function useEventStream(eventId) {
  const { accessToken } = useAuthStore();
  const [stats, setStats] = useState(null);
  const [connected, setConnected] = useState(false);
  const esRef = useRef(null);

  useEffect(() => {
    if (!eventId || !accessToken) return;

    // EventSource doesn't support custom headers — pass token as query param
    // The backend reads it from ?token= for SSE routes only
    const url = `${API_BASE}/stream/event/${eventId}?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener('stats', (e) => {
      try { setStats(JSON.parse(e.data)); } catch { /* ignore malformed */ }
    });

    es.onopen = () => setConnected(true);
    es.onerror = () => {
      setConnected(false);
      // EventSource auto-reconnects — no manual retry needed
    };

    return () => {
      es.close();
      esRef.current = null;
      setConnected(false);
    };
  }, [eventId, accessToken]);

  return { stats, connected };
}

// ── Platform-wide stream (admin dashboard) ────────────────────────────────────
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

    es.addEventListener('stats', (e) => {
      try { setStats(JSON.parse(e.data)); } catch { /* ignore */ }
    });

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    return () => {
      es.close();
      esRef.current = null;
      setConnected(false);
    };
  }, [accessToken]);

  return { stats, connected };
}
