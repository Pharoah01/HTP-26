import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import { authApi } from '../../api/index.js';

export default function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuthStore();

  useEffect(() => {
    const token = params.get('token');
    if (!token) { navigate('/'); return; }

    // Store token then fetch user
    useAuthStore.getState().setAccessToken(token);
    authApi.me()
      .then((r) => {
        const user = r.data.data.user;
        login(user, token);
        navigate(user.profileComplete ? '/dashboard' : '/profile/complete', { replace: true });
      })
      .catch(() => navigate('/auth/error', { replace: true }));
  }, []); // eslint-disable-line

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <p className="font-pixel text-xs text-muted animate-pulse">AUTHENTICATING...</p>
    </div>
  );
}
