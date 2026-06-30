import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { rsvpApi, eventsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import api from '../../api/client.js';

export default function AdminRsvp() {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [showCloseWaitlist, setShowCloseWaitlist] = useState(false);
  const { success, error: toastError, warn } = useToast();

  useEffect(() => {
    api.get('/events').then((r) => {
      setEvents(r.data.data.events);
      if (r.data.data.events.length > 0) setSelectedEvent(r.data.data.events[0]);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedEvent) loadMetrics(selectedEvent.id);
  }, [selectedEvent]);

  async function loadMetrics(eventId) {
    try {
      const r = await rsvpApi.metrics(eventId);
      setMetrics(r.data.data);
    } catch { setMetrics(null); }
  }

  async function triggerRound(round) {
    if (!selectedEvent) return;
    setActionLoading(`round${round}`);
    try {
      const r = await rsvpApi.trigger({ eventId: selectedEvent.id, round });
      success(`Round ${round} triggered — ${r.data.data.triggered} participants notified`);
      loadMetrics(selectedEvent.id);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to trigger');
    } finally { setActionLoading(null); }
  }

  async function triggerAllEvents(round) {
    setActionLoading(`all_round${round}`);
    let totalTriggered = 0;
    try {
      for (const ev of events) {
        try {
          const r = await rsvpApi.trigger({ eventId: ev.id, round });
          totalTriggered += r.data.data.triggered;
        } catch { /* skip events that fail (e.g., no confirmed registrations) */ }
      }
      success(`Round ${round} triggered for all events — ${totalTriggered} total participants notified`);
      if (selectedEvent) loadMetrics(selectedEvent.id);
    } catch (e) {
      toastError('Failed to trigger for all events');
    } finally { setActionLoading(null); }
  }

  async function promoteWaitlist() {
    if (!selectedEvent) return;
    setActionLoading('promote');
    try {
      const r = await rsvpApi.promote({ eventId: selectedEvent.id });
      success(`${r.data.data.promoted} participants promoted from waitlist`);
      loadMetrics(selectedEvent.id);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed');
    } finally { setActionLoading(null); }
  }

  async function exportCsv() {
    if (!selectedEvent) return;
    try {
      const response = await api.get(`/rsvp/export/${selectedEvent.id}`, { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedEvent.slug}-registrations.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      success('CSV downloaded');
    } catch (e) {
      toastError('Failed to export CSV');
    }
  }

  if (loading) return <div className="skeleton h-64" />;

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <h1 className="glow-title text-2xl">RSVP Management</h1>

      {/* Event selector */}
      <div className="flex flex-wrap gap-2">
        {events.map((ev) => (
          <button
            key={ev.id}
            type="button"
            onClick={() => setSelectedEvent(ev)}
            className={`text-xs px-3 py-2.5 border font-pixel transition-colors ${
              selectedEvent?.id === ev.id
                ? 'border-purple text-purple bg-[rgba(111,53,255,0.12)]'
                : 'border-border-accent text-muted hover:border-purple-2'
            }`}
          >
            {ev.name}
          </button>
        ))}
      </div>

      {metrics && (
        <>
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            <MetricCard label="Capacity" value={metrics.capacity} color="text-text" />
            <MetricCard label="Total Registered" value={metrics.totalRegistered} color="text-purple" />
            <MetricCard label="Confirmed" value={metrics.confirmed} color="text-green-400" />
            <MetricCard label="Waitlisted" value={metrics.waitlisted} color="text-yellow-400" />
            <MetricCard label="RSVP Pending" value={metrics.rsvpPending} color="text-yellow-400" />
            <MetricCard label="RSVP Confirmed" value={metrics.rsvpConfirmed} color="text-green-400" />
            <MetricCard label="RSVP Declined" value={metrics.rsvpDeclined} color="text-red-400" />
            <MetricCard label="Final Confirmed" value={metrics.finalConfirmed} color="text-green-400" />
            <MetricCard label="Final Declined" value={metrics.finalDeclined} color="text-red-400" />
            <MetricCard label="Expected Attendance" value={metrics.expectedAttendance} color="text-purple-2" />
            <MetricCard label="Checked In" value={metrics.checkedIn} color="text-green-400" />
            <MetricCard label="No Show" value={metrics.noShow} color="text-red-400" />
          </div>

          {/* RSVP Round Info */}
          <div className="card flex flex-col gap-3">
            <p className="font-pixel text-xs text-purple-2">RSVP Rounds</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="border border-border-accent p-3">
                <p className="text-muted">Round 1</p>
                <p className="text-text mt-1">{metrics.rsvpRound1At ? `Triggered: ${new Date(metrics.rsvpRound1At).toLocaleString()}` : 'Not triggered'}</p>
                {metrics.rsvpDeadline1 && <p className="text-yellow-400 mt-1">Deadline: {new Date(metrics.rsvpDeadline1).toLocaleString()}</p>}
              </div>
              <div className="border border-border-accent p-3">
                <p className="text-muted">Round 2</p>
                <p className="text-text mt-1">{metrics.rsvpRound2At ? `Triggered: ${new Date(metrics.rsvpRound2At).toLocaleString()}` : 'Not triggered'}</p>
                {metrics.rsvpDeadline2 && <p className="text-yellow-400 mt-1">Deadline: {new Date(metrics.rsvpDeadline2).toLocaleString()}</p>}
              </div>
            </div>
          </div>

          {/* Actions — SUPER_ADMIN only */}
          {isSuperAdmin && (
          <div className="card flex flex-col gap-3">
            <p className="font-pixel text-xs text-purple-2">Actions (SUPER_ADMIN)</p>
            <p className="text-xs text-muted">Per Event (selected: {selectedEvent?.name})</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerRound(1)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'round1' ? '...' : 'Round 1 — This Event'}
              </button>
              <button
                type="button"
                onClick={() => triggerRound(2)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'round2' ? '...' : 'Round 2 — This Event'}
              </button>
              <button
                type="button"
                onClick={promoteWaitlist}
                disabled={!!actionLoading}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                {actionLoading === 'promote' ? '...' : 'Promote Waitlist'}
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                Export CSV
              </button>
            </div>
            <p className="text-xs text-muted mt-2">All Events (triggers for every event at once)</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerAllEvents(1)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'all_round1' ? '...' : 'Round 1 — All Events'}
              </button>
              <button
                type="button"
                onClick={() => triggerAllEvents(2)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'all_round2' ? '...' : 'Round 2 — All Events'}
              </button>
            </div>
            <p className="text-xs text-muted mt-2">Reminders and Controls</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  setActionLoading('remind1');
                  try {
                    const r = await rsvpApi.sendReminders({ eventId: selectedEvent.id, round: 1 });
                    success(`Reminder sent to ${r.data.data.reminded} participants (Round 1)`);
                  } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
                  finally { setActionLoading(null); }
                }}
                disabled={!!actionLoading}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                {actionLoading === 'remind1' ? '...' : 'Send Reminders (R1)'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setActionLoading('remind2');
                  try {
                    const r = await rsvpApi.sendReminders({ eventId: selectedEvent.id, round: 2 });
                    success(`Reminder sent to ${r.data.data.reminded} participants (Round 2)`);
                  } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
                  finally { setActionLoading(null); }
                }}
                disabled={!!actionLoading}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                {actionLoading === 'remind2' ? '...' : 'Send Reminders (R2)'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setActionLoading('pause');
                  try {
                    const r = await rsvpApi.togglePause({ eventId: selectedEvent.id });
                    success(r.data.data.registrationPaused ? 'Registration paused' : 'Registration resumed');
                    loadMetrics(selectedEvent.id);
                  } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
                  finally { setActionLoading(null); }
                }}
                disabled={!!actionLoading}
                className="btn-secondary text-xs px-4 py-2.5"
              >
                {actionLoading === 'pause' ? '...' : 'Pause/Resume Registration'}
              </button>
              <button
                type="button"
                onClick={() => setShowCloseWaitlist(true)}
                disabled={!!actionLoading}
                className="btn-danger text-xs px-4 py-2.5"
              >
                {actionLoading === 'closeWaitlist' ? '...' : 'Close Waitlist'}
              </button>
            </div>
          </div>
          )}

          {/* Participant Details by Status */}
          <ParticipantBreakdown eventId={selectedEvent.id} />

          {/* Close Waitlist Confirmation */}
          <ConfirmModal
            open={showCloseWaitlist}
            onConfirm={async () => {
              setShowCloseWaitlist(false);
              setActionLoading('closeWaitlist');
              try {
                const r = await rsvpApi.closeWaitlist({ eventId: selectedEvent.id });
                success(`Waitlist closed — ${r.data.data.rejected} participants notified`);
                loadMetrics(selectedEvent.id);
              } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
              finally { setActionLoading(null); }
            }}
            onCancel={() => setShowCloseWaitlist(false)}
            title="Close Waitlist"
            message={`This will reject all remaining waitlisted participants for ${selectedEvent?.name} and send them a notification email. This action cannot be undone.`}
            confirmLabel="Close Waitlist"
            cancelLabel="Cancel"
            variant="danger"
          />
        </>
      )}
    </div>
  );
}

function ParticipantBreakdown({ eventId }) {
  const [regs, setRegs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [rsvpSearch, setRsvpSearch] = useState('');

  useEffect(() => {
    if (!eventId) return;
    setLoading(true);
    api.get(`/registrations/admin?eventId=${eventId}&limit=500`)
      .then((r) => setRegs(r.data.data?.registrations || []))
      .catch(() => setRegs([]))
      .finally(() => setLoading(false));
  }, [eventId]);

  const statuses = ['ALL', 'CONFIRMED', 'WAITLISTED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'RSVP_DECLINED', 'RSVP_EXPIRED', 'NO_SHOW', 'CANCELLED'];
  const filtered = (filter === 'ALL' ? regs : regs.filter((r) => r.status === filter)).filter(r => {
    if (!rsvpSearch) return true;
    const q = rsvpSearch.toLowerCase();
    return r.user?.profile?.fullName?.toLowerCase().includes(q) || r.user?.htpId?.toLowerCase().includes(q) || r.team?.name?.toLowerCase().includes(q);
  });

  const STATUS_COLOR = {
    CONFIRMED: 'text-green-400', WAITLISTED: 'text-muted', RSVP_PENDING: 'text-yellow-400',
    RSVP_CONFIRMED: 'text-green-400', RSVP_DECLINED: 'text-red-400', RSVP_EXPIRED: 'text-red-400',
    NO_SHOW: 'text-red-400',
    CANCELLED: 'text-red-400',
  };

  if (loading) return <div className="skeleton h-32" />;

  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="font-pixel text-xs text-purple-2">Participant Details ({filtered.length})</p>
        <input
          className="input text-sm w-full sm:w-48"
          placeholder="Search name / HTP-ID / team..."
          value={rsvpSearch}
          onChange={(e) => setRsvpSearch(e.target.value)}
        />
      </div>

      {/* Status filter tabs */}
      <div className="flex gap-1 flex-wrap">
        {statuses.map((s) => {
          const count = s === 'ALL' ? regs.length : regs.filter((r) => r.status === s).length;
          if (s !== 'ALL' && count === 0) return null;
          return (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`text-xs px-2 py-1 border transition-colors ${filter === s ? 'border-purple text-purple-2' : 'border-border-accent text-muted hover:text-text'}`}
            >
              {s.replace('_', ' ')} ({count})
            </button>
          );
        })}
      </div>

      {/* Participant list */}
      {filtered.length === 0 ? (
        <p className="text-xs text-muted">No participants in this status.</p>
      ) : (
        <div className="flex flex-col gap-1 max-h-96 overflow-y-auto">
          {filtered.map((r) => (
            <div key={r.id} className="border border-border-accent p-2 flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5 min-w-0">
                <p className="text-xs truncate">{r.user?.profile?.fullName || r.user?.email || 'Unknown'}</p>
                <p className="text-xs text-muted truncate">{r.user?.htpId} {r.team?.name ? `· Team: ${r.team.name}` : ''}</p>
              </div>
              <div className="flex flex-col items-end gap-0.5 shrink-0">
                <span className={`text-xs ${STATUS_COLOR[r.status] || 'text-muted'}`}>{r.status.replace('_', ' ')}</span>
                {r.rsvp1Response && <span className="text-xs text-muted">R1: {r.rsvp1Response}</span>}
                {r.rsvp2Response && <span className="text-xs text-muted">R2: {r.rsvp2Response}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, color }) {
  return (
    <div className="border border-border-accent p-3 text-center">
      <p className={`font-pixel text-lg ${color}`}>{value}</p>
      <p className="text-xs text-muted mt-1">{label}</p>
    </div>
  );
}
