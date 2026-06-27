import { useEffect, useState, useRef } from 'react';
import { useAuthStore } from '../../store/authStore.js';
import api from '../../api/client.js';

export default function NotificationBell() {
  const { user } = useAuthStore();
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const isPrivileged = user && !['PARTICIPANT', 'ADMIN'].includes(user.role);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    function handler(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  async function loadNotifications() {
    if (!user) return;
    try {
      // Participants get personal notifications from /profile/notifications
      // Privileged roles get operational notifications from /admin/notifications
      const endpoint = isPrivileged ? '/admin/notifications' : '/profile/notifications';
      const r = await api.get(endpoint);
      setNotifications(r.data.data.notifications || []);
    } catch { /* ignore */ }
  }

  async function markAllRead() {
    if (!user) return;
    try {
      const endpoint = isPrivileged ? '/admin/notifications/read' : '/profile/notifications/read';
      await api.post(endpoint);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!user) return;
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);

  // Show for all authenticated users
  if (!user) return null;

  function handleOpen() {
    if (!open) {
      loadNotifications();
      // Mark as read when opening
      markAllRead();
    }
    setOpen(!open);
  }

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={handleOpen}
        className="relative text-muted hover:text-purple-2 transition-colors p-1"
        title="Notifications"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-pixel" style={{ fontSize: '0.5rem' }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
          <div className="fixed inset-x-3 top-14 bottom-auto z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-h-[60vh] overflow-y-auto border border-border-accent bg-[#0a0714] shadow-xl rounded-sm">
            <div className="p-3 border-b border-[#2e2350] flex items-center justify-between sticky top-0 bg-[#0a0714] z-10">
              <p className="font-pixel text-xs text-purple-2">Notifications</p>
              <span className="text-xs text-muted">{notifications.length}</span>
            </div>
            {notifications.length === 0 ? (
              <p className="p-6 text-xs text-muted text-center">No notifications</p>
            ) : (
              <div className="flex flex-col">
                {notifications.slice(0, 30).map((n) => (
                  <div key={n.id} className={`p-3 border-b border-[#1a1230] flex flex-col gap-1 ${!n.read ? 'bg-purple/5 border-l-2 border-l-purple' : ''}`}>
                    <div className="flex items-start gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${n.priority === 'critical' ? 'bg-red-500' : n.priority === 'high' ? 'bg-yellow-500' : 'bg-purple'}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-pixel leading-snug">{n.title}</p>
                        <p className="text-xs text-muted mt-0.5 leading-relaxed">{n.message}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-muted" style={{ fontSize: '0.6rem' }}>
                            {new Date(n.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}
                          </span>
                          <span className="text-purple-2" style={{ fontSize: '0.55rem' }}>{n.category}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
      )}
    </div>
  );
}
