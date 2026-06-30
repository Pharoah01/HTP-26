import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import { downloadCsv } from '../../utils/exportCsv.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';

export default function AdminTeams() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [teams, setTeams] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [inspectTeam, setInspectTeam] = useState(null);
  const { success, error: toastError } = useToast();
  const limit = 30;

  useEffect(() => {
    api.get('/events').then(r => {
      setEvents((r.data.data.events || []).filter(e => e.format === 'TEAM'));
    }).catch(() => {});
  }, []);

  useEffect(() => { loadTeams(); }, [page, eventId]);

  async function loadTeams() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit });
      if (eventId) params.append('eventId', eventId);
      if (search) params.append('search', search);
      const r = await api.get(`/monitor/teams?${params}`);
      setTeams(r.data.data.teams || []);
      setTotal(r.data.meta?.total || 0);
    } catch {
      setTeams([]);
    }
    setLoading(false);
  }

  function handleSearch(val) {
    setSearch(val);
    clearTimeout(window._teamSearchTimer);
    window._teamSearchTimer = setTimeout(() => { setPage(1); loadTeams(); }, 300);
  }

  function handleExport() {
    if (!teams.length) { toastError('No data to export'); return; }
    const rows = teams.map(t => ({
      Team_Name: t.name,
      Event: t.event?.name || '',
      Leader: t.leader?.profile?.fullName || t.leader?.htpId || '',
      Members: t._count?.members || t.members?.length || 0,
      Locked: t.isLocked ? 'Yes' : 'No',
      Created: t.createdAt ? new Date(t.createdAt).toISOString() : '',
    }));
    downloadCsv(rows, `teams-${eventId || 'all'}-${new Date().toISOString().slice(0, 10)}`);
    success('CSV exported');
  }

  const totalPages = Math.ceil(total / limit);
  const eventOptions = [{ value: '', label: 'All Events' }, ...events.map(e => ({ value: e.id, label: e.name }))];

  return (
    <div className="flex flex-col gap-6 px-2 sm:px-0">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <h1 className="glow-title text-lg sm:text-2xl">Teams <span className="text-muted text-sm font-mono normal-case">({total})</span></h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          className="input text-sm w-full sm:w-64"
          placeholder="Search team name..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <div className="w-full sm:w-48">
          <CyberSelect value={eventId} onChange={(v) => { setEventId(v); setPage(1); }} options={eventOptions} />
        </div>
        <button onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
      </div>

      {/* Teams list */}
      {loading ? <div className="skeleton h-64" /> : teams.length === 0 ? (
        <p className="text-muted text-sm">No teams found.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {teams.map(t => (
            <div
              key={t.id}
              className="card p-4 flex flex-col gap-2 cursor-pointer hover:border-purple-2 transition-colors"
              onClick={() => setInspectTeam(t)}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-pixel text-xs truncate">{t.name}</p>
                  <p className="text-xs text-muted mt-0.5">{t.event?.name} · {t._count?.members || t.members?.length || 0} members</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {t.isLocked && <span className="badge text-xs badge-yellow">Locked</span>}
                  <span className="text-xs text-muted">Leader: {t.leader?.profile?.fullName || t.leader?.htpId || '—'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Prev</button>
          <span className="text-xs text-muted">{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Next</button>
        </div>
      )}

      {/* Team Inspector */}
      <TeamInspector team={inspectTeam} onClose={() => setInspectTeam(null)} />
    </div>
  );
}


function TeamInspector({ team, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!team) { setDetail(null); return; }
    // Use the team data directly since monitor endpoint already includes members
    setDetail(team);
  }, [team]);

  useEffect(() => {
    if (!team) return;
    function handler(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [team, onClose]);

  const isOpen = !!team;
  const t = detail || team;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
        style={{ borderLeft: '2px solid #9b7dff' }}
      >
        <div className="h-full overflow-y-auto bg-[#0a0714] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-[#2e2350]">
            <h2 className="font-pixel text-sm text-purple-2">{t?.name || 'Team Details'}</h2>
            <button type="button" onClick={onClose} className="btn-secondary text-xs px-2 py-1">Close</button>
          </div>

          {!t ? (
            <div className="flex-1 p-4"><div className="skeleton h-32" /></div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
              {/* Team Info */}
              <div className="card flex flex-col gap-2">
                <p className="kicker text-xs">Team Info</p>
                <DetailRow label="Name" value={t.name} />
                <DetailRow label="Event" value={t.event?.name} />
                <DetailRow label="Event Day" value={t.event?.day} />
                <DetailRow label="Invite Code" value={t.inviteCode} mono />
                <DetailRow label="Locked" value={t.isLocked ? 'Yes' : 'No'} />
                <DetailRow label="Created" value={t.createdAt ? new Date(t.createdAt).toLocaleString() : null} />
              </div>

              {/* Leader */}
              <div className="card flex flex-col gap-2">
                <p className="kicker text-xs">Leader</p>
                <DetailRow label="Name" value={t.leader?.profile?.fullName} />
                <DetailRow label="HTP-ID" value={t.leader?.htpId} />
                <DetailRow label="Email" value={t.leader?.email} />
                <DetailRow label="Phone" value={t.leader?.profile?.phone} />
                <DetailRow label="College" value={t.leader?.profile?.collegeName} />
              </div>

              {/* Members */}
              <div className="card flex flex-col gap-3">
                <p className="kicker text-xs">Members ({t.members?.length || t._count?.members || 0})</p>
                {(t.members || []).map((m, i) => (
                  <div key={i} className="flex flex-col gap-1 border-b border-border-accent last:border-0 pb-2 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-text">{m.user?.profile?.fullName || m.user?.htpId || '—'}</p>
                      {m.userId === t.leaderId && <span className="badge text-xs badge-purple">Leader</span>}
                    </div>
                    <p className="text-xs text-muted">{m.user?.htpId} · {m.user?.email}</p>
                    {m.user?.profile?.phone && <p className="text-xs text-muted">Phone: {m.user.profile.phone}</p>}
                    {m.user?.profile?.collegeName && <p className="text-xs text-purple-2">{m.user.profile.collegeName}</p>}
                    {m.user?.profile?.department && <p className="text-xs text-muted">{m.user.profile.department}</p>}
                  </div>
                ))}
              </div>

              {/* Registrations */}
              {t.registrations && t.registrations.length > 0 && (
                <div className="card flex flex-col gap-2">
                  <p className="kicker text-xs">Registrations</p>
                  {t.registrations.map((reg, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted">{reg.user?.profile?.fullName || reg.user?.htpId || '—'}</span>
                      <span className={`badge text-xs ${reg.status === 'CONFIRMED' ? 'badge-green' : reg.status === 'REGISTERED' ? 'badge-purple' : reg.status === 'CANCELLED' ? 'badge-red' : 'badge-yellow'}`}>
                        {reg.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function DetailRow({ label, value, mono }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-muted">{label}</span>
      <span className={`text-xs text-right ${mono ? 'font-mono' : ''}`} style={{ wordBreak: 'break-all' }}>{value}</span>
    </div>
  );
}
