import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import { authApi } from '../../api/index.js';
import NotificationBell from './NotificationBell.jsx';

// ── Public navigation links (visible to everyone) ---
const PUBLIC_LINKS = [
  { to: '/events',   label: 'Events' },
  { to: '/sponsors', label: 'Sponsors' },
  { to: '/rules',    label: 'Rules' },
  { to: '/contact',  label: 'Contact' },
];

// ── Account menu (role-based, inside avatar dropdown) ─────────────────────────
function getAccountLinks(role) {
  const links = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/teams', label: 'Teams' },
  ];
  if (role === 'SUPER_ADMIN') links.push({ to: '/admin', label: 'Admin' }, { to: '/ops', label: 'Mods' });
  else if (role === 'ADMIN') links.push({ to: '/admin', label: 'Admin' }, { to: '/ops', label: 'Mods' });
  else if (role === 'OWASPHTP26') links.push({ to: '/ops', label: 'Mods' });
  links.push({ to: '/profile/edit', label: 'Edit Profile' });
  return links;
}

// Desktop nav buttons (shown in the top bar)
function getDesktopNavLinks(role) {
  const links = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/teams', label: 'Teams' },
  ];
  if (role === 'SUPER_ADMIN') links.push({ to: '/admin', label: 'Admin' }, { to: '/ops', label: 'Mods' });
  else if (role === 'ADMIN') links.push({ to: '/admin', label: 'Admin' }, { to: '/ops', label: 'Mods' });
  else if (role === 'OWASPHTP26') links.push({ to: '/ops', label: 'Mods' });
  return links;
}

// Desktop dropdown only shows Edit Profile (nav links are already buttons)
function getDesktopDropdownLinks() {
  return [{ to: '/profile/edit', label: 'Edit Profile' }];
}

// Mobile dropdown shows everything (no nav buttons visible)
function getMobileDropdownLinks(role) {
  return getAccountLinks(role);
}

// ── Avatar dropdown ───────────────────────────────────────────────────────────
function AvatarMenu({ user, onLogout, mobile = false, onOpen, links }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handler(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next && onOpen) onOpen(); // close other menus
  }

  const name = user.profile?.fullName || user.email;
  const initial = name?.[0]?.toUpperCase();
  const accountLinks = links || getAccountLinks(user.role);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={handleToggle}
        className={`flex items-center justify-center w-8 h-8 rounded-full border-2 transition-colors overflow-hidden focus:outline-none ${
          open ? 'border-purple' : 'border-border-accent hover:border-purple-2'
        }`}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {user.profile?.avatarUrl
          ? <img src={user.profile.avatarUrl} alt={name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          : <div className="w-full h-full bg-surface flex items-center justify-center font-pixel text-purple text-xs">
              {initial}
            </div>
        }
      </button>

      {open && (
        <>
          {/* Backdrop on mobile */}
          {mobile && <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setOpen(false)} />}
          <div
            className={`${mobile ? 'fixed right-3 top-14' : 'absolute right-0 top-full mt-2'} w-56 border border-border-accent flex flex-col overflow-hidden z-50`}
            style={{ background: 'rgba(10,7,20,0.99)', backdropFilter: 'blur(12px)', boxShadow: '0 8px 32px rgba(111,53,255,0.2)' }}
          >
            {/* Identity */}
            <div className="px-4 py-3 border-b border-border-accent">
              <p className="font-pixel text-text text-xs truncate">{name}</p>
              <p className="text-muted text-xs truncate mt-0.5">{user.htpId}</p>
            </div>

            {/* Account links */}
            {accountLinks.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className="px-4 py-3 text-xs font-pixel text-purple-2 hover:bg-purple/10 hover:text-text transition-colors border-b border-border-accent/50 uppercase tracking-widest"
              >
                {label}
              </Link>
            ))}

            {/* Logout */}
            <button
              onClick={() => { setOpen(false); onLogout(); }}
              className="px-4 py-3 text-xs font-pixel text-red-400 hover:bg-red-900/10 transition-colors text-left uppercase tracking-widest"
            >
              Logout
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Main Navbar ───────────────────────────────────────────────────────────────
export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => { setMobileNavOpen(false); }, [location.pathname]);

  async function handleLogout() {
    try { await authApi.logout(); } catch { /* ignore */ }
    logout();
    navigate('/');
  }

  return (
    <>
      <header
        className="sticky top-0 z-30 w-full border-b border-border-accent"
        style={{ background: 'rgba(10,7,20,0.95)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      >
        <div className="flex items-center h-14 px-4 sm:px-6 lg:px-8">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0 mr-4">
            <img src="/planet_logo.png" alt="HTP" className="h-8 w-7 object-cover" />
            <span className="font-pixel text-purple-2 hidden sm:block text-xs uppercase tracking-widest">
              Hack The Planet
            </span>
          </Link>

          {/* Desktop public nav */}
          <nav className="hidden md:flex items-center gap-1 flex-1">
            {PUBLIC_LINKS.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`px-3 py-2 text-xs font-pixel uppercase tracking-widest transition-colors ${
                  location.pathname === to || location.pathname.startsWith(to + '/')
                    ? 'text-purple'
                    : 'text-muted hover:text-purple-2'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>

          {/* Right side */}
          <div className="ml-auto flex items-center gap-2">
            {/* Desktop: auth links + bell + avatar */}
            <div className="hidden md:flex items-center gap-2">
              {user ? (
                <>
                  {getDesktopNavLinks(user.role).map(({ to, label }) => (
                    <Link key={to} to={to} className="btn-secondary text-xs px-3 py-1.5">{label}</Link>
                  ))}
                  <NotificationBell />
                  <AvatarMenu user={user} onLogout={handleLogout} links={getDesktopDropdownLinks()} />
                </>
              ) : (
                <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`} className="btn-primary text-xs px-4 py-2">
                  Login
                </a>
              )}
            </div>
            {/* Mobile: hamburger + bell + avatar */}
            <div className="md:hidden flex items-center gap-2">
              <button
                className="flex flex-col justify-center items-center w-8 h-8 gap-1 shrink-0"
                onClick={() => setMobileNavOpen((o) => !o)}
                aria-label="Navigation menu"
              >
                <span className={`block w-5 h-0.5 bg-purple-2 transition-all duration-200 ${mobileNavOpen ? 'rotate-45 translate-y-1.5' : ''}`} />
                <span className={`block w-5 h-0.5 bg-purple-2 transition-all duration-200 ${mobileNavOpen ? 'opacity-0' : ''}`} />
                <span className={`block w-5 h-0.5 bg-purple-2 transition-all duration-200 ${mobileNavOpen ? '-rotate-45 -translate-y-1.5' : ''}`} />
              </button>
              {user && <NotificationBell />}
              {user ? (
                <AvatarMenu user={user} onLogout={handleLogout} mobile={true} onOpen={() => setMobileNavOpen(false)} links={getMobileDropdownLinks(user.role)} />
              ) : (
                <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`} className="btn-primary text-xs px-3 py-1.5">
                  Login
                </a>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile public navigation dropdown */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-20 md:hidden" onClick={() => setMobileNavOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <nav
            className="absolute top-14 left-0 right-0 border-b border-border-accent flex flex-col py-2"
            style={{ background: 'rgba(10,7,20,0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {PUBLIC_LINKS.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={`px-5 py-3 text-xs font-pixel uppercase tracking-widest transition-colors ${
                  location.pathname === to ? 'text-purple' : 'text-purple-2 active:text-text'
                }`}
              >
                {label}
              </Link>
            ))}
            {!user && (
              <div className="px-5 py-3">
                <a
                  href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`}
                  className="btn-primary text-xs w-full text-center block py-3"
                >
                  Login with Google
                </a>
              </div>
            )}
          </nav>
        </div>
      )}
    </>
  );
}
