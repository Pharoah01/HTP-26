import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';

// Renders children only if user has one of the allowed roles
// Falls back to fallback prop or redirects to /dashboard
export default function RoleGuard({ roles = [], children, fallback = null }) {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/" replace />;
  if (!roles.includes(user.role)) {
    return fallback ?? <Navigate to="/dashboard" replace />;
  }
  return children;
}
