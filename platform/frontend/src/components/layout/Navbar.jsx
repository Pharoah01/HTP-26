import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import { authApi } from '../../api/index.js';
import NotificationBell from './NotificationBell.jsx';

// ── Avatar button with dropdown (Edit Profile + Logout) ───────────────────────
function AvatarMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handler(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handler(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  const name = user.profile?.fullName || user.email;
  const initial = name?.[0]?.toUpperCase();

  return (
    <div ref={ref} className="relative">
      {/* Avatar trigger */}
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center justify-center w-8 h-8 rounded-full border-2 transition-colors ${
          open ? 'border-purple' : 'border-border-accent hover:border-purple-2'
        } overflow-hidden focus:outline-none`}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {user.profile?.avatarUrl
          ? <img src={user.profile.avatarUrl} alt={name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          : <div className="w-full h-full bg-surface flex items-center justify-center font-pixel text-purple" style={{ fontSize: '0.55rem' }}>
              {initial}
            </div>
        }
      </button>

      {/* Dropdown */}
      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-52 border border-border-accent flex flex-col overflow-hidden"
          style={{
            background: 'rgba(10,7,20,0.99)',
            backdropFilter: 'blur(16px)',
            boxShadow: '0 8px 32px rgba(111,53,255,0.25)',
            zIndex: 9999,
          }}
        >
          {/* Identity */}
          <div className="px-4 py-3 border-b border-border">
            <p className="font-pixel text-text truncate" style={{ fontSize: '0.6rem' }}>{name}</p>
            <p className="text-muted truncate mt-0.5" style={{ fontSize: '0.55rem' }}>{user.htpId}</p>
          </div>
          {/* Actions */}
          <Link
            to="/profile/edit"
            onClick={() => setOpen(false)}
            className="px-4 py-3 text-left font-pixel text-purple-2 hover:bg-[rgba(111,53,255,0.12)] hover:text-text transition-colors border-b border-border"
            style={{ fontSize: '0.6rem' }}
          >
            ✎ Edit Profile
          </Link>
          <button
            onClick={() => { setOpen(false); onLogout(); }}
            className="px-4 py-3 text-left font-pixel text-red-400 hover:bg-[rgba(239,68,68,0.08)] transition-colors"
            style={{ fontSize: '0.6rem' }}
          >
            ⏻ Logout
          </button>
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false); // mobile drawer

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  async function handleLogout() {
    try { await authApi.logout(); } catch { /* ignore */ }
    logout();
    navigate('/');
  }

  const publicLinks = [
    { to: '/events',   label: 'Events'           },
    { to: '/schedule', label: 'Schedule'          },
    { to: '/sponsors', label: 'Sponsors'          },
    { to: '/contact',  label: 'Contact'           },
    { to: '/rules',    label: 'Rules & Regulations' },
  ];

  const authLinks = user ? [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/teams',     label: 'Teams'     },
    ...(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? [{ to: '/admin', label: 'Admin' }] : []),
    ...(user.role === 'OWASPHTP26' || user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? [{ to: '/ops', label: 'Mods' }] : []),
  ] : [];

  return (
    <>
      <header className="sticky top-0 z-30 w-full"
        style={{ background: 'rgba(13,9,25,0.92)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }}>
        <div className="flex items-center gap-0 border-b border-border-accent px-4 sm:px-8 h-14">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 mr-2" onClick={() => setOpen(false)}>
            <img src="/planet_logo.png" alt="HTP" className="h-9 w-8 object-cover" />
            <span className="font-pixel text-purple-2 hidden lg:block" style={{ fontSize: '0.6rem' }}>
              HACK THE PLANET
            </span>
          </Link>

          {/* Desktop nav — left-stacked */}
          <nav className="hidden md:flex items-center">
            {publicLinks.map(({ to, label }) => (
              <Link key={to} to={to}
                className={`font-pixel px-3 py-2 h-14 flex items-center uppercase tracking-widest transition-colors border-b-2 ${
                  location.pathname === to
                    ? 'text-purple border-purple'
                    : 'text-purple-2 hover:text-text border-transparent hover:border-border-accent'
                }`}
                style={{ fontSize: '0.6rem' }}>
                {label}
              </Link>
            ))}
          </nav>

          {/* Right side */}
          <div className="ml-auto flex items-center gap-2">

            {/* Desktop: nav links + avatar menu (avatar last) */}
            <div className="hidden md:flex items-center gap-2">
              {user ? (
                <>
                  {authLinks.map(({ to, label }) => (
                    <Link key={to} to={to} className="btn-secondary text-xs px-3 py-1.5">{label}</Link>
                  ))}
                  {/* Notification bell */}
                  <NotificationBell />
                  {/* Avatar with dropdown — rightmost */}
                  <AvatarMenu user={user} onLogout={handleLogout} />
                </>
              ) : (
                <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`} className="btn-primary text-xs px-4 py-2">
                  Login
                </a>
              )}
            </div>

            {/* Mobile: notification bell + avatar (if logged in) or hamburger */}
            <div className="md:hidden flex items-center gap-2">
              {user && <NotificationBell />}
              {user ? (
                /* Avatar acts as the mobile menu trigger */
                <button
                  onClick={() => setOpen((o) => !o)}
                  className={`flex items-center justify-center w-9 h-9 rounded-full border-2 transition-colors overflow-hidden shrink-0 ${
                    open ? 'border-purple' : 'border-border-accent'
                  }`}
                  aria-label={open ? 'Close menu' : 'Open menu'}
                  aria-expanded={open}
                >
                  {user.profile?.avatarUrl
                    ? <img src={user.profile.avatarUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    : <div className="w-full h-full bg-surface flex items-center justify-center font-pixel text-purple" style={{ fontSize: '0.6rem' }}>
                        {(user.profile?.fullName || user.email)?.[0]?.toUpperCase()}
                      </div>
                  }
                </button>
              ) : (
                /* Hamburger for logged-out users */
                <button
                  className="flex flex-col justify-center items-center w-10 h-10 gap-1.5 shrink-0"
                  onClick={() => setOpen((o) => !o)}
                  aria-label={open ? 'Close menu' : 'Open menu'}
                  aria-expanded={open}
                >
                  <span className={`block w-6 h-0.5 bg-purple-2 transition-all duration-200 ${open ? 'rotate-45 translate-y-2' : ''}`} />
                  <span className={`block w-6 h-0.5 bg-purple-2 transition-all duration-200 ${open ? 'opacity-0' : ''}`} />
                  <span className={`block w-6 h-0.5 bg-purple-2 transition-all duration-200 ${open ? '-rotate-45 -translate-y-2' : ''}`} />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-20 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="absolute top-14 left-0 right-0 border-b border-border-accent flex flex-col"
            style={{ background: 'rgba(10,7,20,0.98)', backdropFilter: 'blur(20px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* User identity strip */}
            {user && (
              <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
                {user.profile?.avatarUrl
                  ? <img src={user.profile.avatarUrl} alt="" className="w-9 h-9 rounded-full border border-border-accent object-cover" referrerPolicy="no-referrer" />
                  : <div className="w-9 h-9 rounded-full border border-border-accent bg-surface flex items-center justify-center font-pixel text-purple text-xs">
                      {(user.profile?.fullName || user.email)?.[0]?.toUpperCase()}
                    </div>
                }
                <div className="flex flex-col gap-0.5 min-w-0">
                  <p className="font-pixel text-text truncate" style={{ fontSize: '0.6rem' }}>
                    {user.profile?.fullName || user.email}
                  </p>
                  <p className="text-muted truncate" style={{ fontSize: '0.6rem' }}>{user.htpId}</p>
                </div>
              </div>
            )}

            <div className="flex flex-col py-2">
              {/* Public links */}
              {publicLinks.map(({ to, label }) => (
                <Link key={to} to={to}
                  className={`font-pixel px-5 py-4 uppercase tracking-widest border-b border-border transition-colors active:bg-surface ${location.pathname === to ? 'text-purple' : 'text-purple-2'}`}
                  style={{ fontSize: '0.65rem' }}>
                  {label}
                </Link>
              ))}

              {user ? (
                <>
                  {/* Auth nav links */}
                  {authLinks.map(({ to, label }) => (
                    <Link key={to} to={to}
                      className={`font-pixel px-5 py-4 uppercase tracking-widest border-b border-border transition-colors active:bg-surface ${location.pathname.startsWith(to) ? 'text-purple' : 'text-purple-2'}`}
                      style={{ fontSize: '0.65rem' }}>
                      {label}
                    </Link>
                  ))}
                  {/* Edit Profile */}
                  <Link to="/profile/edit"
                    className="font-pixel px-5 py-4 uppercase tracking-widest border-b border-border text-purple-2 active:bg-surface"
                    style={{ fontSize: '0.65rem' }}>
                    ✎ Edit Profile
                  </Link>
                  {/* Logout */}
                  <button
                    onClick={handleLogout}
                    className="font-pixel px-5 py-4 uppercase tracking-widest text-left text-red-400 active:bg-surface"
                    style={{ fontSize: '0.65rem' }}>
                    ⏻ Logout
                  </button>
                </>
              ) : (
                <div className="px-5 py-4">
                  <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`}
                    className="btn-primary text-xs w-full text-center block py-4">
                    Login with Google
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
