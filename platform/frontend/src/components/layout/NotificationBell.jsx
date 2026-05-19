import { useEffect, useState } from 'react';
import { useAuthStore } from '../../store/authStore.js';
import api from '../../api/client.js';

export default function NotificationBell() {
  const { user } = useAuthStore();
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);

  const isPrivileged = user && user.role !== 'PARTICIPANT';

  async function loadNotifications() {
    if (!isPrivileged) return;
    try {
      const r = await api.get('/admin/notifications');
      setNotifications(r.data.data.notifications || []);
    } catch { /* ignore */ }
  }

  async function markAllRead() {
    if (!isPrivileged) return;
    try {
      await api.post('/admin/notifications/read');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!isPrivileged) return;
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [isPrivileged]);

  // Don't render for participants
  if (!isPrivileged) return null;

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
    <div className="relative">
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
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-3 sm:inset-x-auto sm:absolute sm:right-0 top-14 sm:top-full sm:mt-2 z-40 sm:w-96 max-h-[70vh] sm:max-h-[28rem] overflow-y-auto border border-border-accent bg-[#0a0714] shadow-xl">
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
                          <span className={`font-pixel ${n.scope === 'SUPER_ADMIN' ? 'text-red-400' : n.scope === 'ADMIN' ? 'text-purple-2' : 'text-green-400'}`} style={{ fontSize: '0.55rem' }}>
                            {n.scope === 'SUPER_ADMIN' ? 'SYSTEM' : n.scope}
                          </span>
                          <span className="text-muted" style={{ fontSize: '0.55rem' }}>{n.category}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
