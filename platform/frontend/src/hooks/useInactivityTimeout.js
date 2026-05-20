import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuthStore } from '../store/authStore.js';
import { authApi } from '../api/index.js';

/**
 * Production-grade session timeout with:
 * - Role-based idle timeout (from backend session policy)
 * - Warning modal 60s before expiry
 * - Auto-logout on timeout
 * - Activity detection via meaningful events (not just mousemove)
 * - Backend-enforced (frontend is UX only — backend validates independently)
 */
export function useInactivityTimeout() {
  const { user, logout } = useAuthStore();
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const idleTimerRef = useRef(null);
  const warningTimerRef = useRef(null);
  const countdownRef = useRef(null);
  const policyRef = useRef(null);

  // Default policy — overridden by backend response
  const getIdleTimeout = useCallback(() => {
    if (policyRef.current?.idleTimeout) return policyRef.current.idleTimeout * 1000;
    // Fallback defaults by role
    const role = user?.role;
    if (role === 'SUPER_ADMIN') return 5 * 60 * 1000;
    if (role === 'ADMIN') return 15 * 60 * 1000;
    if (role === 'OWASPHTP26') return 20 * 60 * 1000;
    return 45 * 60 * 1000; // PARTICIPANT
  }, [user?.role]);

  const WARNING_BEFORE = 60 * 1000; // 60 seconds warning

  const handleLogout = useCallback(() => {
    setShowWarning(false);
    authApi.logout().catch(() => {});
    logout();
    window.location.href = '/';
  }, [logout]);

  const handleStayLoggedIn = useCallback(() => {
    setShowWarning(false);
    setCountdown(60);
    if (countdownRef.current) clearInterval(countdownRef.current);
    // Refresh token to extend session
    authApi.refresh().catch(() => {});
    resetTimer();
  }, []);

  const resetTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    setShowWarning(false);

    const idleMs = getIdleTimeout();
    const warningAt = idleMs - WARNING_BEFORE;

    // Show warning 60s before idle expiry
    if (warningAt > 0) {
      warningTimerRef.current = setTimeout(() => {
        setShowWarning(true);
        setCountdown(60);
        countdownRef.current = setInterval(() => {
          setCountdown((c) => {
            if (c <= 1) {
              clearInterval(countdownRef.current);
              handleLogout();
              return 0;
            }
            return c - 1;
          });
        }, 1000);
      }, warningAt);
    }

    // Hard logout at idle timeout
    idleTimerRef.current = setTimeout(handleLogout, idleMs);
  }, [getIdleTimeout, handleLogout]);

  useEffect(() => {
    if (!user) {
      setShowWarning(false);
      return;
    }

    // Meaningful activity events (not just mousemove spam)
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    const handler = () => {
      if (!showWarning) resetTimer(); // Don't reset during warning
    };

    events.forEach((e) => window.addEventListener(e, handler, { passive: true }));
    resetTimer();

    return () => {
      events.forEach((e) => window.removeEventListener(e, handler));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [user?.id, user?.role]);

  // Store policy from backend (set by App.jsx after /me call)
  const setPolicy = useCallback((policy) => {
    policyRef.current = policy;
    if (user) resetTimer(); // Re-apply with new policy
  }, [user, resetTimer]);

  return { showWarning, countdown, handleStayLoggedIn, handleLogout, setPolicy };
}
