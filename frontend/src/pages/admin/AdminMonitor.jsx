import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { monitorApi, adminApi, eventsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import { usePlatformStream } from '../../hooks/useEventStream.js';

// --- Tab definitions ---
const TABS = ['OVERVIEW', 'PARTICIPANTS', 'TEAMS', 'QR MONITOR', 'OPS ACTIVITY', 'ANALYTICS', 'EXPORT'];

// --- Helpers ---
function fmt(n) { return n == null ? '—' : Number(n).toLocaleString(); }
function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

function StatusBadge({ status }) {
  const map = {
    CONFIRMED: 'badge-green',
    PENDING:   'badge-yellow',
    CANCELLED: 'badge-red',
    WAITLISTED:'badge',
    PRESENT:   'badge-green',
    ABSENT:    'badge-red',
    LOCKED:    'badge-green',
    ACTIVE:    'badge',
  };
  return <span className={`badge text-xs ${map[status] || 'badge'}`}>{status}</span>;
}

function MetricCard({ label, value, color = 'text-purple' }) {
  return (
    <div className="card p-4 flex flex-col gap-1">
      <p className="text-xs text-muted uppercase tracking-widest">{label}</p>
      <p className={`font-pixel text-2xl ${color}`}>{fmt(value)}</p>
    </div>
  );
}

function CapacityBar({ pct: p }) {
  return (
    <div className="w-full bg-surface h-1.5 rounded-sm overflow-hidden">
      <div className="bg-purple h-1.5 transition-all" style={{ width: `${Math.min(100, p || 0)}%` }} />
    </div>
  );
}

function HorizBar({ label, value, max, color = 'bg-purple' }) {
  const w = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="font-pixel text-xs text-muted w-36 truncate shrink-0">{label}</span>
      <div className="flex-1 bg-surface h-3 rounded-sm overflow-hidden">
        <div className={`${color} h-3 transition-all`} style={{ width: `${w}%` }} />
      </div>
      <span className="font-pixel text-xs text-purple-2 w-10 text-right shrink-0">{fmt(value)}</span>
    </div>
  );
}

// --- CSV helper ---
function toCSV(rows) {
  if (!rows || !rows.length) return '';
  const keys = Object.keys(rows[0]);
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => escape(r[k])).join(','))].join('\n');
}

function triggerDownload(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// TAB: OVERVIEW

function OverviewTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { error: toastError } = useToast();

  useEffect(() => {
    monitorApi.overview()
      .then((r) => setData(r.data.data))
      .catch(() => toastError('Failed to load overview'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="skeleton h-64" />;
  if (!data) return <p className="text-muted text-xs">No data.</p>;

  const { totals = {}, events = [] } = data;

  const cards = [
    { label: 'Total Users',           value: totals.totalUsers,           color: 'text-purple' },
    { label: 'Confirmed Registrations',value: totals.confirmedRegistrations,color: 'text-purple' },
    { label: 'Present',               value: totals.present,              color: 'text-green-400' },
    { label: 'Teams',                 value: totals.teams,                color: 'text-purple' },
    { label: 'Active QR',             value: totals.activeQr,             color: 'text-purple' },
    { label: 'Pending Replacements',  value: totals.pendingReplacements,  color: 'text-yellow-400' },
    { label: 'Open Incidents',        value: totals.openIncidents,        color: 'text-red-400' },
    { label: 'Waitlisted',            value: totals.waitlisted,           color: 'text-yellow-400' },
    { label: 'Wristbanded',           value: totals.wristbanded,          color: 'text-green-400' },
    { label: 'Badged',                value: totals.badged,               color: 'text-green-400' },
    { label: 'Cancelled',             value: totals.cancelled,            color: 'text-red-400' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {cards.map((c) => <MetricCard key={c.label} {...c} />)}
      </div>

      {events.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border-accent">
                {['Event', 'Day', 'Confirmed', 'Present', 'Teams', 'Attendance %', 'Capacity'].map((h) => (
                  <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => {
                const attPct = pct(ev.present, ev.confirmed);
                const capPct = pct(ev.confirmed, ev.capacity);
                return (
                  <tr key={ev.id} className="border-b border-border-accent hover:bg-surface transition-colors">
                    <td className="py-2 px-3 font-pixel text-xs">{ev.name}</td>
                    <td className="py-2 px-3 text-muted">{ev.day}</td>
                    <td className="py-2 px-3 text-purple">{fmt(ev.confirmed)}</td>
                    <td className="py-2 px-3 text-green-400">{fmt(ev.present)}</td>
                    <td className="py-2 px-3 text-purple-2">{fmt(ev.teams)}</td>
                    <td className="py-2 px-3 text-yellow-400">{attPct}%</td>
                    <td className="py-2 px-3 w-32">
                      <CapacityBar pct={capPct} />
                      <span className="text-muted" style={{ fontSize: '0.6rem' }}>{capPct}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


// TAB: PARTICIPANTS

function ParticipantsTab({ events }) {
  const [participants, setParticipants] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [eventId, setEventId] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const debounceRef = useRef(null);
  const { error: toastError } = useToast();
  const LIMIT = 50;

  const load = useCallback(async (q, eid, p) => {
    setLoading(true);
    try {
      const r = await monitorApi.participants({ search: q || undefined, eventId: eid || undefined, page: p, limit: LIMIT });
      setParticipants(r.data.data.participants || []);
      setTotal(r.data.meta?.total || 0);
    } catch { toastError('Failed to load participants'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(search, eventId, page); }, [page, eventId]);

  function handleSearch(val) {
    setSearch(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); load(val, eventId, 1); }, 300);
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const eventOptions = [
    { value: '', label: 'All Events' },
    ...events.map((e) => ({ value: e.id, label: e.name })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 items-center">
        <input
          className="input text-sm w-full sm:w-64"
          placeholder="Search name / email / HTP-ID..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <CyberSelect value={eventId} onChange={(v) => { setEventId(v); setPage(1); }} options={eventOptions} className="w-full sm:w-48" />
        <span className="text-xs text-muted font-pixel">{fmt(total)} results</span>
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border-accent">
                {['Name', 'HTP-ID', 'Email', 'College', 'Regs', 'Status'].map((h) => (
                  <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {participants.map((p) => (
                <React.Fragment key={p.id}>
                  <tr
                    className="border-b border-border-accent hover:bg-surface cursor-pointer transition-colors"
                    onClick={() => setExpanded(expanded === p.id ? null : p.id)}
                  >
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-purple flex items-center justify-center font-pixel text-xs text-bg shrink-0">
                          {(p.profile?.fullName || p.htpId || '?')[0].toUpperCase()}
                        </div>
                        <span className="font-pixel text-xs">{p.profile?.fullName || '—'}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-purple-2 font-mono">{p.htpId}</td>
                    <td className="py-2 px-3 text-muted">{p.email}</td>
                    <td className="py-2 px-3 text-muted truncate max-w-[140px]">{p.profile?.collegeName || '—'}</td>
                    <td className="py-2 px-3 text-purple">{p.registrations?.length ?? 0}</td>
                    <td className="py-2 px-3">
                      <span className={`badge text-xs ${p.isActive ? 'badge-green' : 'badge-red'}`}>
                        {p.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                  </tr>
                  {expanded === p.id && (
                    <tr key={`${p.id}-exp`} className="bg-surface border-b border-border-accent">
                      <td colSpan={6} className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted">
                            <span>Phone: <span className="text-text">{p.profile?.phone || '—'}</span></span>
                            <span>City: <span className="text-text">{p.profile?.city || '—'}</span></span>
                            <span>Dept: <span className="text-text">{p.profile?.department || '—'}</span></span>
                            <span>Year: <span className="text-text">{p.profile?.yearOfStudy || '—'}</span></span>
                          </div>
                          {p.registrations?.length > 0 && (
                            <div className="flex flex-col gap-1 mt-1">
                              <p className="font-pixel text-muted uppercase" style={{ fontSize: '0.55rem' }}>Registrations</p>
                              {p.registrations.map((reg) => (
                                <div key={reg.id} className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs text-purple-2">{reg.event?.name || reg.eventId}</span>
                                  <StatusBadge status={reg.status} />
                                  {reg.attendance && <StatusBadge status={reg.attendance.status} />}
                                  {reg.attendance?.wristbandIssued && <span className="badge-green text-xs">Wristband</span>}
                                  {reg.attendance?.badgeIssued && <span className="badge-green text-xs">Stickers</span>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">← Prev</button>
          <span className="text-xs text-muted font-pixel">Page {page} / {totalPages}</span>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">Next →</button>
        </div>
      )}
    </div>
  );
}


// TAB: TEAMS

function TeamsTab({ events }) {
  const [teams, setTeams] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [eventId, setEventId] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const debounceRef = useRef(null);
  const { error: toastError } = useToast();
  const LIMIT = 50;

  const load = useCallback(async (q, eid, p) => {
    setLoading(true);
    try {
      const r = await monitorApi.teams({ search: q || undefined, eventId: eid || undefined, page: p, limit: LIMIT });
      setTeams(r.data.data.teams || []);
      setTotal(r.data.meta?.total || 0);
    } catch { toastError('Failed to load teams'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(search, eventId, page); }, [page, eventId]);

  function handleSearch(val) {
    setSearch(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); load(val, eventId, 1); }, 300);
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const eventOptions = [
    { value: '', label: 'All Events' },
    ...events.map((e) => ({ value: e.id, label: e.name })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 items-center">
        <input
          className="input text-sm w-full sm:w-64"
          placeholder="Search team name..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <CyberSelect value={eventId} onChange={(v) => { setEventId(v); setPage(1); }} options={eventOptions} className="w-full sm:w-48" />
        <span className="text-xs text-muted font-pixel">{fmt(total)} teams</span>
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border-accent">
                {['Team Name', 'Event', 'Leader', 'Members', 'Status', 'Reg Status'].map((h) => (
                  <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <React.Fragment key={t.id}>
                  <tr
                    className="border-b border-border-accent hover:bg-surface cursor-pointer transition-colors"
                    onClick={() => setExpanded(expanded === t.id ? null : t.id)}
                  >
                    <td className="py-2 px-3 font-pixel text-xs">{t.name}</td>
                    <td className="py-2 px-3 text-purple-2">{t.event?.name || '—'}</td>
                    <td className="py-2 px-3">
                      <span className="text-purple font-mono">{t.leader?.htpId}</span>
                      <span className="text-muted ml-1">{t.leader?.profile?.fullName || ''}</span>
                    </td>
                    <td className="py-2 px-3 text-purple">{t.members?.length ?? 0}/{t.maxSize ?? '?'}</td>
                    <td className="py-2 px-3">
                      <StatusBadge status={t.isLocked ? 'LOCKED' : 'ACTIVE'} />
                    </td>
                    <td className="py-2 px-3">
                      {t.registration && <StatusBadge status={t.registration.status} />}
                    </td>
                  </tr>
                  {expanded === t.id && (
                    <tr key={`${t.id}-exp`} className="bg-surface border-b border-border-accent">
                      <td colSpan={6} className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <p className="font-pixel text-muted uppercase mb-1" style={{ fontSize: '0.55rem' }}>Members</p>
                          {t.members?.map((m) => (
                            <div key={m.id} className="flex items-center gap-3 text-xs">
                              <span className="text-purple font-mono">{m.user?.htpId || m.htpId}</span>
                              <span className="text-text">{m.user?.profile?.fullName || '—'}</span>
                              {m.attendance && <StatusBadge status={m.attendance.status} />}
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">← Prev</button>
          <span className="text-xs text-muted font-pixel">Page {page} / {totalPages}</span>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">Next →</button>
        </div>
      )}
    </div>
  );
}


// TAB: QR MONITOR

function QrMonitorTab({ events }) {
  const [data, setData] = useState(null);
  const [eventId, setEventId] = useState('');
  const [loading, setLoading] = useState(false);
  const { error: toastError } = useToast();

  const eventOptions = [
    { value: '', label: 'All Events' },
    ...events.map((e) => ({ value: e.id, label: e.name })),
  ];

  async function load(eid) {
    setLoading(true);
    try {
      const r = await monitorApi.qr({ eventId: eid || undefined });
      setData(r.data.data);
    } catch { toastError('Failed to load QR data'); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(eventId); }, [eventId]);

  const stats = data?.stats || {};
  const highScan = data?.highScanTokens || [];
  const revoked = data?.recentlyRevoked || [];

  return (
    <div className="flex flex-col gap-6">
      <CyberSelect
        value={eventId}
        onChange={(v) => setEventId(v)}
        options={eventOptions}
        className="w-full sm:w-56"
      />

      {loading ? <div className="skeleton h-48" /> : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard label="Active"  value={stats.active}  color="text-green-400" />
            <MetricCard label="Used"    value={stats.used}    color="text-purple" />
            <MetricCard label="Revoked" value={stats.revoked} color="text-red-400" />
            <MetricCard label="Expired" value={stats.expired} color="text-yellow-400" />
          </div>

          {highScan.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-pixel text-xs text-yellow-400 uppercase tracking-widest">High Scan Count Tokens</p>
              <div className="card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border-accent">
                      {['HTP-ID', 'Event', 'Scan Count', 'Last Scanned'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {highScan.map((t) => (
                      <tr key={t.id} className="border-b border-border-accent hover:bg-surface">
                        <td className="py-2 px-3 text-purple font-mono">{t.user?.htpId || '—'}</td>
                        <td className="py-2 px-3 text-muted">{t.event?.name || '—'}</td>
                        <td className="py-2 px-3 text-yellow-400 font-pixel">{t.scanCount}</td>
                        <td className="py-2 px-3 text-muted">{t.lastScannedAt ? new Date(t.lastScannedAt).toLocaleString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {revoked.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-pixel text-xs text-red-400 uppercase tracking-widest">Recently Revoked</p>
              <div className="card overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border-accent">
                      {['HTP-ID', 'Event', 'Revoked At', 'Reason'].map((h) => (
                        <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {revoked.map((t) => (
                      <tr key={t.id} className="border-b border-border-accent hover:bg-surface">
                        <td className="py-2 px-3 text-purple font-mono">{t.user?.htpId || '—'}</td>
                        <td className="py-2 px-3 text-muted">{t.event?.name || '—'}</td>
                        <td className="py-2 px-3 text-muted">{t.revokedAt ? new Date(t.revokedAt).toLocaleString() : '—'}</td>
                        <td className="py-2 px-3 text-red-400">{t.revokeReason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}


// TAB: OPS ACTIVITY

function OpsActivityTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { error: toastError } = useToast();

  useEffect(() => {
    monitorApi.opsActivity()
      .then((r) => setData(r.data.data))
      .catch(() => toastError('Failed to load ops activity'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="skeleton h-64" />;
  if (!data) return <p className="text-muted text-xs">No data.</p>;

  const { actionBreakdown = {}, topActors = [], recentLogs = [] } = data;

  const actionColors = {
    SCAN:                 'text-green-400',
    MARK_ATTENDANCE:      'text-purple',
    OVERRIDE:             'text-yellow-400',
    REPLACEMENT_APPROVE:  'text-purple-2',
    INCIDENT_CREATE:      'text-red-400',
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Action breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {Object.entries(actionBreakdown).map(([action, count]) => (
          <div key={action} className="card p-4 flex flex-col gap-1">
            <p className="text-xs text-muted uppercase tracking-widest" style={{ fontSize: '0.6rem' }}>{action.replace(/_/g, ' ')}</p>
            <p className={`font-pixel text-2xl ${actionColors[action] || 'text-purple'}`}>{fmt(count)}</p>
          </div>
        ))}
      </div>

      {/* Top actors */}
      {topActors.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-pixel text-xs text-purple uppercase tracking-widest">Top Actors</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border-accent">
                  {['Actor', 'Name', 'Action Count'].map((h) => (
                    <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {topActors.map((a, i) => (
                  <tr key={i} className="border-b border-border-accent hover:bg-surface">
                    <td className="py-2 px-3 text-purple font-mono">{a.htpId || a.actorHtpId || '—'}</td>
                    <td className="py-2 px-3 text-text">{a.name || a.actorName || '—'}</td>
                    <td className="py-2 px-3 text-purple font-pixel">{fmt(a.count || a.actionCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent logs */}
      {recentLogs.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-pixel text-xs text-purple uppercase tracking-widest">Recent Logs (last 50)</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border-accent">
                  {['Time', 'Actor', 'Action', 'Target', 'Resource'].map((h) => (
                    <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentLogs.map((log, i) => (
                  <tr key={i} className="border-b border-border-accent hover:bg-surface">
                    <td className="py-2 px-3 text-muted whitespace-nowrap">{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                    <td className="py-2 px-3 text-purple font-mono">{log.actorName || log.actor?.profile?.fullName || log.actorHtpId || log.actor?.htpId || '—'}</td>
                    <td className="py-2 px-3">
                      <span className={`font-pixel ${actionColors[log.action] || 'text-purple-2'}`} style={{ fontSize: '0.6rem' }}>{log.action}</span>
                    </td>
                    <td className="py-2 px-3 text-muted font-mono">{log.targetName || log.target?.profile?.fullName || log.targetHtpId || log.target?.htpId || '—'}</td>
                    <td className="py-2 px-3 text-muted truncate max-w-[120px]">{log.resource || log.resourceId || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


// TAB: ANALYTICS

function AnalyticsTab() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { error: toastError } = useToast();

  useEffect(() => {
    monitorApi.analytics()
      .then((r) => setData(r.data.data))
      .catch(() => toastError('Failed to load analytics'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="skeleton h-64" />;
  if (!data) return <p className="text-muted text-xs">No data.</p>;

  const { eventStats = [], collegeDistribution = [] } = data;

  const maxRegs = Math.max(...eventStats.map((e) => e.registrations || 0), 1);
  const maxCollege = Math.max(...collegeDistribution.map((c) => c.count || 0), 1);

  return (
    <div className="flex flex-col gap-8">
      {/* Event stats table */}
      {eventStats.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-pixel text-xs text-purple uppercase tracking-widest">Event Statistics</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border-accent">
                  {['Event', 'Registrations', 'Attendance', 'Teams', 'Attendance %', 'Capacity %'].map((h) => (
                    <th key={h} className="text-left py-2 px-3 text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.55rem' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {eventStats.map((ev) => (
                  <tr key={ev.id} className="border-b border-border-accent hover:bg-surface">
                    <td className="py-2 px-3 font-pixel text-xs">{ev.name}</td>
                    <td className="py-2 px-3 text-purple">{fmt(ev.registrations)}</td>
                    <td className="py-2 px-3 text-green-400">{fmt(ev.attendance)}</td>
                    <td className="py-2 px-3 text-purple-2">{fmt(ev.teams)}</td>
                    <td className="py-2 px-3 text-yellow-400">{pct(ev.attendance, ev.registrations)}%</td>
                    <td className="py-2 px-3 text-purple">{pct(ev.registrations, ev.capacity)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Registrations bar chart */}
      {eventStats.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="font-pixel text-xs text-purple uppercase tracking-widest">Registrations by Event</p>
          <div className="card p-4 flex flex-col gap-3">
            {eventStats.map((ev) => (
              <HorizBar
                key={ev.id}
                label={ev.name}
                value={ev.registrations || 0}
                max={maxRegs}
                color="bg-purple"
              />
            ))}
          </div>
        </div>
      )}

      {/* College distribution */}
      {collegeDistribution.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="font-pixel text-xs text-purple uppercase tracking-widest">College Distribution (Top 15)</p>
          <div className="card p-4 flex flex-col gap-3">
            {collegeDistribution.slice(0, 15).map((c, i) => (
              <HorizBar
                key={i}
                label={c.college || c.collegeName || 'Unknown'}
                value={c.count || 0}
                max={maxCollege}
                color="bg-purple-2"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


// TAB: EXPORT

const EXPORT_TYPES = [
  { value: 'registrations', label: 'Registrations' },
  { value: 'attendance',    label: 'Attendance' },
  { value: 'participants',  label: 'Participants' },
  { value: 'teams',         label: 'Teams' },
  { value: 'incidents',     label: 'Incidents' },
];

const FORMAT_OPTIONS = [
  { value: 'json', label: 'JSON' },
  { value: 'csv',  label: 'CSV' },
];

function ExportTab({ events }) {
  const [exportType, setExportType] = useState('registrations');
  const [eventId, setEventId] = useState('');
  const [format, setFormat] = useState('json');
  const [loading, setLoading] = useState(false);
  const [lastExport, setLastExport] = useState(null);
  const { success, error: toastError } = useToast();

  const eventOptions = [
    { value: '', label: 'All Events' },
    ...events.map((e) => ({ value: e.id, label: e.name })),
  ];

  async function handleExport() {
    setLoading(true);
    try {
      const r = await monitorApi.export({ type: exportType, eventId: eventId || undefined, format: 'json' });
      // API response: { success, data: { data: [...], filename, type, total } }
      const payload = r.data.data;
      const rows = payload.data;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${exportType}_${timestamp}`;

      if (format === 'csv') {
        const csv = toCSV(Array.isArray(rows) ? rows : [rows]);
        triggerDownload(csv, `${filename}.csv`, 'text/csv');
      } else {
        triggerDownload(JSON.stringify(rows, null, 2), `${filename}.json`, 'application/json');
      }

      const info = { type: exportType, format, eventId: eventId || 'all', time: new Date().toLocaleString(), count: Array.isArray(rows) ? rows.length : 1 };
      setLastExport(info);
      success(`Exported ${info.count} records as ${format.toUpperCase()}`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Export failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-lg">
      <div className="card p-5 flex flex-col gap-4">
        <p className="font-pixel text-xs text-purple uppercase tracking-widest">Export Data</p>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.6rem' }}>Type</label>
          <CyberSelect value={exportType} onChange={setExportType} options={EXPORT_TYPES} />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.6rem' }}>Event (optional)</label>
          <CyberSelect value={eventId} onChange={setEventId} options={eventOptions} />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted uppercase tracking-widest font-pixel" style={{ fontSize: '0.6rem' }}>Participation</label>
          <CyberSelect value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
        </div>

        <button
          onClick={handleExport}
          disabled={loading}
          className="btn-primary text-sm py-2"
        >
          {loading ? 'Exporting...' : `Export as ${format.toUpperCase()}`}
        </button>
      </div>

      {lastExport && (
        <div className="card p-4 flex flex-col gap-1 border-border-accent">
          <p className="font-pixel text-xs text-muted uppercase tracking-widest">Last Export</p>
          <p className="text-xs text-text">{lastExport.type} · {lastExport.format.toUpperCase()} · {lastExport.count} records</p>
          <p className="text-xs text-muted">{lastExport.time} · Event: {lastExport.eventId}</p>
        </div>
      )}
    </div>
  );
}


// MAIN PAGE

export default function AdminMonitor() {
  const [activeTab, setActiveTab] = useState('OVERVIEW');
  const [events, setEvents] = useState([]);
  const { connected } = usePlatformStream();

  // Load events list once for filters
  useEffect(() => {
    eventsApi.list()
      .then((r) => setEvents(r.data.data.events || []))
      .catch(() => {});
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      {/* Header */}
      <section className="card relative overflow-hidden p-6 scanline">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div className="flex items-start justify-between">
          <div>
            <p className="kicker">Admin Panel</p>
            <h1 className="glow-title mt-2 text-2xl">Monitor</h1>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
            <span className="font-pixel text-muted" style={{ fontSize: '0.5rem' }}>
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
            <Link to="/admin" className="btn-secondary text-xs px-2 py-1 ml-2">← Admin</Link>
          </div>
        </div>
      </section>

      {/* Tab navigation */}
      <div className="overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`
                font-pixel text-xs px-3 py-2 border transition-colors whitespace-nowrap
                ${activeTab === tab
                  ? 'border-purple text-purple bg-surface'
                  : 'border-border-accent text-muted hover:text-text hover:border-purple-2'
                }
              `}
              style={{ fontSize: '0.6rem' }}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'OVERVIEW'     && <OverviewTab />}
        {activeTab === 'PARTICIPANTS' && <ParticipantsTab events={events} />}
        {activeTab === 'TEAMS'        && <TeamsTab events={events} />}
        {activeTab === 'QR MONITOR'   && <QrMonitorTab events={events} />}
        {activeTab === 'OPS ACTIVITY' && <OpsActivityTab />}
        {activeTab === 'ANALYTICS'    && <AnalyticsTab />}
        {activeTab === 'EXPORT'       && <ExportTab events={events} />}
      </div>
    </div>
  );
}
