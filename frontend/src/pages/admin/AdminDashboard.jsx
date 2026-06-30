import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../api/index.js';
import { usePlatformStream } from '../../hooks/useEventStream.js';
import { useAuthStore } from '../../store/authStore.js';
import { usePwaInstall } from '../../hooks/usePwaInstall.js';

export default function AdminDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuthStore();
  const { canInstall, installed, promptInstall } = usePwaInstall();

  // Real-time platform stats
  const { stats: liveStats, connected } = usePlatformStream();

  useEffect(() => {
    adminApi.metrics().then((r) => setMetrics(r.data.data)).finally(() => setLoading(false));
  }, []);

  // Merge live stats into metrics
  const display = metrics ? {
    ...metrics,
    totalUsers:         liveStats?.totalUsers         ?? metrics.totalUsers,
    totalRegistrations: liveStats?.totalRegistrations ?? metrics.totalRegistrations,
    totalAttendance:    liveStats?.totalAttendance     ?? metrics.totalAttendance,
    openIncidents:      liveStats?.openIncidents       ?? metrics.openIncidents,
  } : null;

  // Tabs restricted from ADMIN: Monitor, Email Logs, Audit Logs, Campaigns, Statistics, Incidents
  const superAdminOnly = ['/admin/monitor', '/admin/email-logs', '/admin/audit-logs', '/admin/campaigns', '/admin/stats', '/admin/incidents'];

  const allNavLinks = [
    ['/admin/stats', 'Statistics'],
    ['/admin/users', 'Users'], ['/admin/events', 'Events'],
    ['/admin/registrations', 'Registrations'], ['/admin/teams', 'Teams'],
    ['/admin/rsvp', 'RSVP'], ['/admin/campaigns', 'Campaigns'],
    ['/admin/hackathon', 'Hackathon'],
    ['/admin/attendance', 'Attendance'], ['/admin/replacements', 'Replacements'],
    ['/admin/incidents', 'Incidents'], ['/admin/audit-logs', 'Audit Logs'],
    ['/admin/email-logs', 'Email Logs'], ['/admin/monitor', 'Monitor'],
  ];

  const navLinks = user?.role === 'ADMIN'
    ? allNavLinks.filter(([to]) => !superAdminOnly.includes(to))
    : allNavLinks;

  const opsLinks = [
    ['/ops', 'OPS Dashboard'], ['/ops/scan', 'QR Scanner'], ['/ops/lookup', 'Participant Lookup'],
  ];

  return (
    <div className="flex flex-col gap-8">
      <section className="card relative overflow-hidden p-6 scanline">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div className="flex items-start justify-between">
          <div>
            <p className="kicker">Admin Panel</p>
            <h1 className="glow-title mt-2 text-2xl">Dashboard</h1>
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
            <span className="font-pixel text-muted" style={{ fontSize: '0.5rem' }}>
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {navLinks.map(([to, label]) => (
          <Link key={to} to={to} className="card tile text-center py-4 cursor-pointer">
            <p className="font-pixel text-xs text-purple-2">{label}</p>
          </Link>
        ))}
      </div>

      {/* OPS Actions — SUPER_ADMIN and Mods only */}
      {user?.role !== 'ADMIN' && (
      <div className="flex flex-col gap-2">
        <p className="kicker text-xs">MODS Actions</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {opsLinks.map(([to, label]) => (
            <Link key={to} to={to} className="card tile text-center py-3 cursor-pointer border-green-900/40 hover:border-green-700">
              <p className="font-pixel text-xs text-green-400">{label}</p>
            </Link>
          ))}
        </div>
      </div>
      )}

      {/* SUPER_ADMIN only — Sponsors + Platform Controls + Reset */}
      {user?.role === 'SUPER_ADMIN' && (
        <>
        <div className="border border-yellow-700/60 bg-yellow-900/10 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <span className="text-yellow-400 text-lg shrink-0">⚠️</span>
          <div className="flex flex-col gap-1">
            <p className="font-pixel text-xs text-yellow-400 uppercase tracking-widest">Caution — Write Access Enabled</p>
            <p className="text-xs text-yellow-200/80 leading-relaxed">If you are unsure about what a page does or how an action works, do not perform any write operations. Contact the developer for guidance before making changes.</p>
          </div>
        </div>

        <div className="border-t border-border-accent pt-4 flex flex-col gap-3">
          <Link
            to="/admin/platform"
            className="card border-yellow-800/50 hover:border-yellow-600 transition-colors text-center py-3 cursor-pointer block"
          >
            <p className="font-pixel text-xs text-yellow-400">Platform Controls</p>
          </Link>
          <Link
            to="/admin/sponsors"
            className="card border-purple/50 hover:border-purple transition-colors text-center py-3 cursor-pointer block"
          >
            <p className="font-pixel text-xs text-purple-2">Manage Sponsors</p>
          </Link>
          <Link
            to="/admin/reset"
            className="card border-red-800/50 hover:border-red-600 transition-colors text-center py-3 cursor-pointer block"
          >
            <p className="font-pixel text-xs text-red-400">Platform Reset</p>
          </Link>
        </div>
        </>
      )}

      {/* Install App — privileged roles only */}
      {canInstall && (
        <div className="border-t border-border-accent pt-4">
          <button
            onClick={promptInstall}
            className="card border-border-accent hover:border-purple transition-colors text-center py-3 cursor-pointer block w-full"
          >
            <p className="font-pixel text-xs text-muted">Install as App</p>
          </button>
        </div>
      )}
      {installed && (
        <div className="border-t border-border-accent pt-4">
          <div className="card border-green-800/40 text-center py-3">
            <p className="font-pixel text-xs text-green-400">App Installed</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {[...Array(5)].map((_, i) => <div key={i} className="skeleton h-24" />)}
        </div>
      ) : display && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              ['Total Users',          display.totalUsers],
              ['Confirmed Regs',       display.totalRegistrations],
              ['Present',              display.totalAttendance],
              ['Pending Replacements', display.pendingReplacements],
              ['Open Incidents',       display.openIncidents],
            ].map(([label, val]) => (
              <div key={label} className="card p-5 flex flex-col gap-2">
                <p className="text-xs text-muted uppercase tracking-widest">{label}</p>
                <p className="font-pixel text-2xl text-purple">{val}</p>
              </div>
            ))}
          </div>

          <section className="flex flex-col gap-3">
            <h2>Events</h2>
            {display.events.map((ev) => (
              <div key={ev.id} className="card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="font-pixel text-xs">{ev.name}</p>
                  <span className="badge text-xs">{ev.day}</span>
                </div>
                <p className="text-xs text-muted">
                  Registered: {ev._count.registrations}/{ev.capacity} · Present: {ev._count.attendances}
                </p>
                <div className="w-full bg-border h-1.5">
                  <div className="bg-purple h-1.5" style={{ width: `${Math.min(100, Math.round(ev._count.registrations / ev.capacity * 100))}%` }} />
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
