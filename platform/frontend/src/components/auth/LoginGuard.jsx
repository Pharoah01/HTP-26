import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import Spinner from '../ui/Spinner.jsx';

// Redirects unauthenticated users to Google login
export default function LoginGuard({ children }) {
  const { user, isLoading, accessToken } = useAuthStore();
  const location = useLocation();

  if (isLoading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  if (!accessToken || !user) {
    // Store intended destination for post-login redirect
    sessionStorage.setItem('redirect_after_login', location.pathname);
    return <Navigate to="/" replace />;
  }
  if (!user.profileComplete && location.pathname !== '/profile/complete') {
    return <Navigate to="/profile/complete" replace />;
  }
  return children;
}
