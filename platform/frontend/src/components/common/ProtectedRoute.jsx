import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import { usePlatformStore } from '../../store/platformStore.js';

export default function ProtectedRoute({ children, roles }) {
  const { user, isLoading } = useAuthStore();
  const { maintenance, emergencyLockdown, registrationFreeze } = usePlatformStore();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <span className="font-pixel text-xs text-muted animate-pulse">LOADING...</span>
      </div>
    );
  }

  if (!user) return <Navigate to="/" replace />;

  // SUPER_ADMIN bypasses ALL platform mode restrictions
  if (user.role !== 'SUPER_ADMIN') {
    // Maintenance mode blocks ALL non-SUPER_ADMIN from protected routes
    if (maintenance.enabled) {
      return <Navigate to="/maintenance" replace />;
    }

    // Emergency lockdown: users can view but not perform actions
    // (Write blocking is handled by the backend; frontend shows banner)
    // But if someone tries to access admin/ops pages during lockdown, redirect
    if (emergencyLockdown.enabled) {
      const isAdminRoute = window.location.pathname.startsWith('/admin');
      const isOpsRoute = window.location.pathname.startsWith('/ops');
      if (isAdminRoute || isOpsRoute) {
        return <Navigate to="/dashboard" replace />;
      }
    }
  }

  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  if (!user.profileComplete && window.location.pathname !== '/profile/complete') {
    return <Navigate to="/profile/complete" replace />;
  }

  return children;
}
