import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import { downloadCsv } from '../../utils/exportCsv.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import UserInspector from '../../components/admin/UserInspector.jsx';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'REGISTERED', label: 'Registered' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'WAITLISTED', label: 'Waitlisted' },
  { value: 'RSVP_PENDING', label: 'RSVP Pending' },
  { value: 'RSVP_CONFIRMED', label: 'RSVP Confirmed' },
  { value: 'RSVP_DECLINED', label: 'RSVP Declined' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CHECKED_IN', label: 'Checked In' },
  { value: 'NO_SHOW', label: 'No Show' },
];

const STATUS_COLOR = {
  REGISTERED: 'text-blue-400',
  CONFIRMED: 'text-green-400',
  WAITLISTED: 'text-yellow-400',
  RSVP_PENDING: 'text-yellow-400',
  RSVP_CONFIRMED: 'text-green-400',
  RSVP_DECLINED: 'text-red-400',
  CANCELLED: 'text-muted',
  REJECTED: 'text-red-400',
  CHECKED_IN: 'text-green-400',
  ATTENDED: 'text-green-400',
  NO_SHOW: 'text-red-400',
  PENDING: 'text-yellow-400',
};

export default function AdminRegistrations() {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [total, setTotal] = useState(0);
  const [activeTotal, setActiveTotal] = useState(0);
  const [cancelledCount, setCancelledCount] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [viewMode, setViewMode] = useState('all'); // 'all' | 'teams'
  const [teamCount, setTeamCount] = useState(0);
  const [inspectUserId, setInspectUserId] = useState(null);
  const { success, error: toastError } = useToast();
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const limit = 30;
  const searchDebounceRef = useRef(null);

  useEffect(() => {
    api.get('/events').then(r => {
      const evs = r.data.data.events || [];
      setEvents(evs);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedEvent) {
      loadRegistrations();
    }
  }, [selectedEvent, page, status]);

  async function loadRegistrations() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit });
      if (selectedEvent) params.append('eventId', selectedEvent.id);
      if (status) params.append('status', status);
      if (search) params.append('search', search);
      const r = await api.get(`/registrations/admin?${params}`);
      setRegistrations(r.data.data.registrations || []);
      setTotal(r.data.meta?.total || 0);
      setActiveTotal(r.data.meta?.activeTotal ?? r.data.meta?.total ?? 0);
      setCancelledCount(r.data.meta?.cancelledCount ?? 0);

      // Fetch total team count for this event
      if (selectedEvent?.format === 'TEAM') {
        api.get(`/monitor/teams?eventId=${selectedEvent.id}&limit=1`).then(tr => {
          setTeamCount(tr.data.meta?.total || 0);
        }).catch(() => {});
      }
    } catch (e) {
      toastError('Failed to load registrations');
      setRegistrations([]);
    }
    setLoading(false);
  }

  async function handleStatusChange(registrationId, newStatus) {
    try {
      await api.patch(`/registrations/admin/${registrationId}/status`, { status: newStatus });
      success(newStatus === 'CONFIRMED' ? 'Registration confirmed — email sent' : `Status updated to ${newStatus}`);
      loadRegistrations();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to update status');
    }
  }

  async function handleBulkConfirm() {
    if (!selectedEvent) { toastError('Select an event first'); return; }
    if (!confirm(`Confirm ALL registered participants for ${selectedEvent.name}? This will send confirmation + RSVP emails to everyone with REGISTERED status.`)) return;
    setBulkLoading(true);
    try {
      const r = await api.post('/registrations/admin/bulk-confirm', { eventId: selectedEvent.id });
      success(r.data.data.message || 'Bulk confirm complete');
      loadRegistrations();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Bulk confirm failed');
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleExport() {
    if (!selectedEvent) { toastError('Select an event first'); return; }
    try {
      // Fetch ALL registrations for this event (no pagination)
      const params = new URLSearchParams({ page: 1, limit: 9999 });
      params.append('eventId', selectedEvent.id);
      if (status) params.append('status', status);
      const r = await api.get(`/registrations/admin?${params}`);
      const allRegs = r.data.data.registrations || [];
      if (!allRegs.length) { toastError('No data to export'); return; }

      const rows = allRegs.map((r, i) => ({
        No: i + 1,
        Name: r.user?.profile?.fullName || '',
        HTP_ID: r.user?.htpId || '',
        Email: r.user?.email || '',
        Phone: r.user?.profile?.phone || '',
        Team: r.team?.name || '',
        College_Name: r.user?.profile?.collegeName || '',
        Department: r.user?.profile?.department || '',
        Year_of_Study: r.user?.profile?.yearOfStudy?.replace('YEAR_', '') || '',
        Status: r.status || '',
        Registered_At: r.registeredAt ? new Date(r.registeredAt).toLocaleString('en-IN') : '',
      }));
      downloadCsv(rows, `registrations-${selectedEvent?.slug || 'all'}-${new Date().toISOString().slice(0, 10)}`);
      success(`Exported ${rows.length} registrations`);
    } catch (e) {
      toastError('Export failed');
    }
  }

  // Group registrations by team for team view
  const teamGroups = (() => {
    if (viewMode !== 'teams' || !selectedEvent || selectedEvent.format !== 'TEAM') return null;
    const groups = {};
    const individual = [];
    for (const r of registrations) {
      if (r.team?.name) {
        if (!groups[r.team.name]) groups[r.team.name] = { members: [], teamName: r.team.name };
        groups[r.team.name].members.push(r);
      } else {
        individual.push(r);
      }
    }
    return { teams: Object.values(groups), individual };
  })();

  const totalPages = Math.ceil(total / limit);
  const isTeamEvent = selectedEvent?.format === 'TEAM';

  if (loading && events.length === 0) return <div className="skeleton h-64" />;

  return (
    <div className="flex flex-col gap-6 px-2 sm:px-0">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <h1 className="glow-title text-lg sm:text-2xl">Registrations</h1>

      {/* Event selector */}
      <div className="flex flex-wrap gap-2">
        {events.map(ev => (
          <button key={ev.id} type="button"
            onClick={() => { setSelectedEvent(ev); setPage(1); setStatus(''); }}
            className={`text-xs px-3 py-2 border font-pixel transition-colors ${selectedEvent?.id === ev.id ? 'border-purple text-purple bg-[rgba(111,53,255,0.12)]' : 'border-border-accent text-muted hover:border-purple-2'}`}>
            {ev.name}
          </button>
        ))}
      </div>

      {!selectedEvent && (
        <p className="text-muted text-sm">Select an event to view registrations.</p>
      )}

      {selectedEvent && (
        <>
          {/* Summary bar */}
          <div className="card p-4 flex flex-wrap gap-4 items-center justify-between">
            <div className="flex flex-wrap gap-4">
              <Stat label="Capacity" value={selectedEvent.capacity} />
              <Stat label="Registered" value={activeTotal} />
              {isTeamEvent && <Stat label="Teams" value={teamCount} />}
              <Stat label="Cancelled" value={cancelledCount} />
              <Stat label="Format" value={selectedEvent.format} />
            </div>

            {/* View toggle for team events */}
            {isTeamEvent && (
              <div className="flex gap-1">
                <button onClick={() => setViewMode('all')}
                  className={`text-xs px-2 py-1 border transition-colors ${viewMode === 'all' ? 'border-purple text-purple-2' : 'border-border-accent text-muted'}`}>
                  Individual
                </button>
                <button onClick={() => setViewMode('teams')}
                  className={`text-xs px-2 py-1 border transition-colors ${viewMode === 'teams' ? 'border-purple text-purple-2' : 'border-border-accent text-muted'}`}>
                  By Team
                </button>
              </div>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 items-center">
            <div className="w-48">
              <CyberSelect value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={STATUS_OPTIONS} />
            </div>
            <input
              className="input w-full sm:w-56 text-sm"
              placeholder="Search name / email / HTP-ID..."
              value={search}
              onChange={(e) => {
                const val = e.target.value;
                setSearch(val);
                clearTimeout(searchDebounceRef.current);
                searchDebounceRef.current = setTimeout(() => { setPage(1); loadRegistrations(); }, 300);
              }}
            />
            <span className="text-xs text-muted">{total} registration{total !== 1 ? 's' : ''}</span>
            {isSuperAdmin && (
              <div className="flex gap-2 ml-auto">
                <button onClick={handleBulkConfirm} disabled={bulkLoading} className="btn-primary text-xs px-3 py-2 disabled:opacity-50">
                  {bulkLoading ? 'Confirming...' : 'Confirm All Registered'}
                </button>
                <button onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
              </div>
            )}
          </div>

          {/* Content */}
          {loading ? (
            <div className="skeleton h-48" />
          ) : viewMode === 'teams' && teamGroups ? (
            <TeamView teams={teamGroups.teams} individual={teamGroups.individual} onStatusChange={handleStatusChange} onUserClick={setInspectUserId} canWrite={isSuperAdmin} />
          ) : (
            <IndividualView registrations={registrations} onStatusChange={handleStatusChange} onUserClick={setInspectUserId} canWrite={isSuperAdmin} isTeamEvent={isTeamEvent} />
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Prev</button>
              <span className="text-xs text-muted">{page} / {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}

      <UserInspector userId={inspectUserId} onClose={() => setInspectUserId(null)} onAction={() => loadRegistrations()} />
    </div>
  );
}

function IndividualView({ registrations, onStatusChange, onUserClick, canWrite, isTeamEvent }) {
  if (registrations.length === 0) return <p className="text-muted text-sm">No registrations found.</p>;

  return (
    <div className="flex flex-col gap-2">
      {/* Header — desktop only */}
      <div className="hidden lg:grid grid-cols-[1.5fr_1fr_110px_70px_120px] gap-3 px-4 py-2 text-xs text-muted uppercase tracking-wider">
        <span>Participant</span>
        <span>Event / Team</span>
        <span>Status</span>
        <span>Date</span>
        {canWrite && !isTeamEvent && <span>Actions</span>}
      </div>

      {registrations.map(r => (
        <div key={r.id} className="card p-3 sm:p-4">
          <div className="lg:grid lg:grid-cols-[1.5fr_1fr_110px_70px_120px] gap-3 flex flex-col gap-2">
            {/* Participant — clickable */}
            <div className="min-w-0 cursor-pointer hover:text-purple-2 transition-colors" onClick={() => onUserClick(r.user?.id || r.userId)}>
              <p className="text-xs text-text truncate">{r.user?.profile?.fullName || r.user?.email}</p>
              <p className="text-xs text-muted truncate">{r.user?.htpId} · {r.user?.email}</p>
            </div>

            {/* Event / Team */}
            <div className="min-w-0">
              <p className="text-xs text-text truncate">{r.event?.name}</p>
              {r.team?.name && <p className="text-xs text-purple-2 truncate">Team: {r.team.name}</p>}
            </div>

            {/* Status */}
            <span className={`text-[0.6rem] font-pixel self-center ${STATUS_COLOR[r.status] || 'text-muted'}`}>
              {r.status?.replace(/_/g, ' ')}
            </span>

            {/* Registered date */}
            <span className="text-[0.6rem] text-muted self-center">
              {r.registeredAt ? new Date(r.registeredAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}
            </span>

            {/* Actions — aligned right (SUPER_ADMIN only, individual events only) */}
            {canWrite && !isTeamEvent && (
            <div className="flex gap-1.5 flex-wrap self-center">
              {['REGISTERED', 'PENDING', 'WAITLISTED', 'REJECTED'].includes(r.status) && (
                <button onClick={() => onStatusChange(r.id, 'CONFIRMED')}
                  className="text-xs border border-green-700 text-green-400 px-2.5 py-1.5 hover:bg-green-900/20">Confirm</button>
              )}
              {['REGISTERED', 'PENDING', 'CONFIRMED', 'WAITLISTED'].includes(r.status) && (
                <button onClick={() => onStatusChange(r.id, 'REJECTED')}
                  className="text-xs border border-red-700 text-red-400 px-2.5 py-1.5 hover:bg-red-900/20">Reject</button>
              )}
            </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function TeamView({ teams, individual, onStatusChange, onUserClick, canWrite }) {
  return (
    <div className="flex flex-col gap-4">
      {teams.map((team, idx) => {
        const hasRegistered = team.members.some(r => r.status === 'REGISTERED');
        return (
        <div key={idx} className="card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="font-pixel text-xs text-purple-2">{team.teamName}</p>
            <div className="flex items-center gap-2">
              {canWrite && hasRegistered && (
                <button
                  onClick={() => team.members.filter(r => r.status === 'REGISTERED').forEach(r => onStatusChange(r.id, 'CONFIRMED'))}
                  className="text-xs border border-green-700 text-green-400 px-2.5 py-1.5 hover:bg-green-900/20"
                >
                  Confirm Team
                </button>
              )}
              {canWrite && team.members.some(r => r.status === 'WAITLISTED') && (
                <button
                  onClick={() => team.members.filter(r => r.status === 'WAITLISTED').forEach(r => onStatusChange(r.id, 'REGISTERED'))}
                  className="text-xs border border-yellow-700 text-yellow-400 px-2.5 py-1.5 hover:bg-yellow-900/20"
                >
                  Promote to Registered
                </button>
              )}
              <span className="text-xs text-muted">{team.members.length} member{team.members.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            {team.members.map(r => (
              <div key={r.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-border-accent last:border-0">
                <div className="min-w-0">
                  <p className="text-xs text-text truncate">{r.user?.profile?.fullName || r.user?.email}</p>
                  <p className="text-xs text-muted">{r.user?.htpId}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-pixel ${STATUS_COLOR[r.status] || 'text-muted'}`}>
                    {r.status?.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
        );
      })}

      {individual.length > 0 && (
        <div className="card p-4 flex flex-col gap-3">
          <p className="font-pixel text-xs text-muted">No Team</p>
          {individual.map(r => (
            <div key={r.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-border-accent last:border-0">
              <div className="min-w-0">
                <p className="text-xs text-text truncate">{r.user?.profile?.fullName || r.user?.email}</p>
                <p className="text-xs text-muted">{r.user?.htpId}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-pixel ${STATUS_COLOR[r.status] || 'text-muted'}`}>
                  {r.status?.replace(/_/g, ' ')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="text-center">
      <p className="font-pixel text-sm text-text">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
