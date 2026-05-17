import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';

export default function ProtectedRoute({ children, roles }) {
  const { user, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <span className="font-pixel text-xs text-muted animate-pulse">LOADING...</span>
      </div>
    );
  }

  if (!user) return <Navigate to="/" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  if (!user.profileComplete && window.location.pathname !== '/profile/complete') {
    return <Navigate to="/profile/complete" replace />;
  }

  return children;
}
