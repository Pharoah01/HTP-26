import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { rsvpApi, eventsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import api from '../../api/client.js';

export default function AdminRsvp() {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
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
      success(`RSVP Round ${round} triggered — ${r.data.data.triggered} participants notified`);
      loadMetrics(selectedEvent.id);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to trigger RSVP');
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

  function exportCsv() {
    if (!selectedEvent) return;
    const url = `${import.meta.env.VITE_API_URL}/rsvp/export/${selectedEvent.id}`;
    window.open(url, '_blank');
  }

  if (loading) return <div className="skeleton h-64" />;

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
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
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => triggerRound(1)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'round1' ? '...' : 'Trigger RSVP Round 1'}
              </button>
              <button
                type="button"
                onClick={() => triggerRound(2)}
                disabled={!!actionLoading}
                className="btn-primary text-xs px-4 py-2.5"
              >
                {actionLoading === 'round2' ? '...' : 'Trigger RSVP Round 2'}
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
          </div>
          )}
        </>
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
