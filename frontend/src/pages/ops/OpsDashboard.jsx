import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { eventsApi, opsApi } from '../../api/index.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import { useEventStream } from '../../hooks/useEventStream.js';
import { useToast } from '../../hooks/useToast.js';

import { usePwaInstall } from '../../hooks/usePwaInstall.js';

//  Quick Incident Modal 
function IncidentModal({ open, onClose, eventId }) {
  const [form, setForm] = useState({ title: '', description: '', severity: 'LOW' });
  const [saving, setSaving] = useState(false);
  const { ops, error: toastError } = useToast();

  if (!open) return null;

  async function submit() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await opsApi.createIncident({ ...form, eventId: eventId || undefined });
      ops(`Incident escalated: ${form.title}`);
      setForm({ title: '', description: '', severity: 'LOW' });
      onClose();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to create incident');
    } finally { setSaving(false); }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="card w-full max-w-sm flex flex-col gap-4 p-5 border-red-800">
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-red-400 uppercase tracking-widest">Escalate Incident</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-text text-lg leading-none">×</button>
        </div>
        <input
          className="input text-xs py-3"
          placeholder="Incident title *"
          value={form.title}
          onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))}
          autoFocus
        />
        <textarea
          className="input text-xs py-3 resize-none"
          rows={3}
          placeholder="Description (optional)"
          value={form.description}
          onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
        />
        <CyberSelect
          value={form.severity}
          onChange={(v) => setForm(f => ({ ...f, severity: v }))}
          options={[
            { value: 'LOW', label: 'LOW' },
            { value: 'MEDIUM', label: 'MEDIUM' },
            { value: 'HIGH', label: 'HIGH' },
            { value: 'CRITICAL', label: 'CRITICAL' },
          ]}
        />
        <div className="flex gap-2">
          <button
            onClick={submit}
            disabled={saving || !form.title.trim()}
            className="btn-danger text-xs py-3 flex-1"
          >
            {saving ? '...' : 'Escalate'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs py-3 flex-1">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// Stat card 
function StatCard({ label, value, color, sub }) {
  return (
    <div className="card p-3 sm:p-4 flex flex-col gap-1">
      <p className="text-xs text-muted uppercase tracking-widest truncate">{label}</p>
      <p className={`font-pixel text-xl sm:text-2xl ${color}`}>{value ?? '-'}</p>
      {sub && <p className="text-xs text-muted truncate">{sub}</p>}
    </div>
  );
}

// Recent check-in row
function CheckInRow({ checkin }) {
  const time = checkin.markedAt
    ? new Date(checkin.markedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    : '-';
  return (
    <div className="flex items-center justify-between py-2 border-b border-border last:border-0 gap-2">
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <p className="text-xs font-pixel truncate">{checkin.user?.profile?.fullName || checkin.user?.htpId || '—'}</p>
        <p className="text-xs text-purple-2 truncate">{checkin.user?.htpId}</p>
      </div>
      <div className="flex flex-col items-end gap-0.5">
        <p className="text-xs text-green-400">{time}</p>
        <div className="flex gap-1">
          {checkin.wristbandIssued && <span className="badge-green text-xs">W</span>}
          {checkin.badgeIssued && <span className="badge-green text-xs">B</span>}
        </div>
      </div>
    </div>
  );
}

// Activity log formatter
const ACTION_LABELS = {
  SCAN: 'QR Scans',
  MARK_ATTENDANCE: 'Attendance',
  OVERRIDE: 'Overrides',
  REPLACEMENT_APPROVE: 'Replacements',
  INCIDENT_CREATE: 'Incidents',
};

function fmtLog(log) {
  const name = log.targetUser?.profile?.fullName || log.targetUser?.htpId || log.resourceId?.slice(0, 8);
  const time = new Date(log.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const map = {
    SCAN: `Scanned - ${name}`,
    MARK_ATTENDANCE: `Marked present - ${name}`,
    OVERRIDE: `Override - ${name}`,
    REPLACEMENT_APPROVE: `Replacement approved - ${name}`,
    INCIDENT_CREATE: `Incident escalated`,
    CREATE: `Created ${log.resource}`,
    UPDATE: `Updated ${log.resource}`,
  };
  return `[${time}] ${map[log.action] || `${log.action} · ${log.resource}`}`;
}

// Main dashboard 
export default function OpsDashboard() {
  const [events, setEvents]       = useState([]);
  const [eventId, setEventId]     = useState('');
  const [baseStats, setBaseStats] = useState(null);
  const [recentCheckins, setRecentCheckins] = useState([]);
  const [loading, setLoading]     = useState(false);
  const [activity, setActivity]   = useState(null);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const { canInstall, installed, promptInstall } = usePwaInstall();

  const { stats: liveStats, connected } = useEventStream(eventId);
  const stats = liveStats ?? baseStats;

  useEffect(() => {
    eventsApi.list().then((r) => {
      const evs = r.data.data.events;
      setEvents(evs);
      if (evs.length > 0) { setEventId(evs[0].id); loadStats(evs[0].id); }
    });
    opsApi.myActivity().then((r) => setActivity(r.data.data)).catch(() => {});
  }, []); // eslint-disable-line

  async function loadStats(eid) {
    setLoading(true);
    try {
      const r = await opsApi.dashboard(eid);
      setBaseStats(r.data.data.stats);
      setRecentCheckins(r.data.data.recentCheckins || []);
    } finally { setLoading(false); }
  }

  function handleEventChange(v) {
    setEventId(v);
    setBaseStats(null);
    setRecentCheckins([]);
    loadStats(v);
  }

  const selectedEvent = events.find((e) => e.id === eventId);

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-lg mx-auto px-3 sm:px-4 md:px-0">

      {/* ── Header ── */}
      <section className="card relative overflow-hidden p-5 scanline">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div className="flex items-start justify-between">
          <div>
            <p className="kicker">Moderators</p>
            <h1 className="glow-title mt-1 text-xl">Mods Dashboard</h1>
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`} />
            <span className="font-pixel text-muted" style={{ fontSize: '0.5rem' }}>
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </section>

      {/* ── Event selector ── */}
      <CyberSelect
        value={eventId}
        onChange={handleEventChange}
        options={events.map((ev) => ({ value: ev.id, label: `${ev.name} (${ev.day})` }))}
        placeholder="Select event"
      />

      {/* ── Lock warning ── */}
      {selectedEvent?.isLocked && (
        <div className="border border-red-800 bg-[rgba(60,0,0,0.2)] p-3 flex items-center gap-2">
          <p className="text-xs text-red-400 font-pixel">ATTENDANCE LOCKED - scanning disabled</p>
        </div>
      )}

      {/* ── Pending replacements alert ── */}
      {stats?.pendingReplacements > 0 && (
        <div className="border border-yellow-800 bg-[rgba(60,50,0,0.2)] p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-xs text-yellow-400">
              {stats.pendingReplacements} pending replacement{stats.pendingReplacements > 1 ? 's' : ''}
            </p>
          </div>
          <span className="text-xs text-muted">Admin approval required</span>
        </div>
      )}

      {/* ── Live stats grid ── */}
      {loading && !stats ? (
        <div className="skeleton h-48" />
      ) : stats && (
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Confirmed"   value={stats.confirmed}           color="text-purple"    />
          <StatCard label="Present"     value={stats.present}             color="text-green-400"
            sub={stats.confirmed > 0 ? `${stats.occupancy}% occupancy` : undefined} />
          <StatCard label="Absent"      value={stats.absent}              color="text-red-400"   />
          <StatCard label="Replaced"    value={stats.replaced}            color="text-yellow-400"/>
          <StatCard label="Wristbanded" value={stats.wristbanded}         color="text-purple-2"  />
          <StatCard label="Badged"      value={stats.badged}              color="text-purple-2"  />
        </div>
      )}

      {/* ── Primary OPS actions ── */}
      <div className="grid grid-cols-1 gap-3">
        <Link to="/ops/scan"   className="btn-primary text-sm py-5 text-center">Live QR Scanner</Link>
        <Link to="/ops/lookup" className="btn-secondary text-sm py-4 text-center">Participant Lookup</Link>
        {canInstall && (
          <button type="button" onClick={promptInstall} className="border border-border-accent text-muted text-xs font-pixel py-3 text-center hover:border-purple-2 hover:text-purple-2 transition-colors">
            Install as App
          </button>
        )}
      </div>

      {/* ── Quick actions row ── */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setIncidentOpen(true)}
          className="border border-red-800 bg-[rgba(60,0,0,0.15)] text-red-400 text-xs font-pixel py-4 uppercase tracking-widest hover:bg-[rgba(60,0,0,0.3)] transition-colors"
        >
          Escalate Incident
        </button>
        <Link
          to="/ops/lookup"
          className="border border-border-accent text-muted text-xs font-pixel py-4 uppercase tracking-widest text-center hover:text-text transition-colors"
        >
          Manual Check-In
        </Link>
      </div>

      {/* ── Recent check-ins feed ── */}
      {recentCheckins.length > 0 && (
        <section className="card flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Recent Check-Ins</p>
            <span className="text-xs text-muted">{recentCheckins.length} shown</span>
          </div>
          <div className="flex flex-col">
            {recentCheckins.map((c) => <CheckInRow key={c.id} checkin={c} />)}
          </div>
        </section>
      )}

      {/* ── My OPS activity ── */}
      {activity && (
        <section className="card flex flex-col gap-4">
          <div>
            <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">My Activity Today</p>
          </div>

          {Object.keys(ACTION_LABELS).some((k) => activity.todayCounts[k]) ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(ACTION_LABELS).map(([action, label]) => {
                const count = activity.todayCounts[action] || 0;
                if (!count) return null;
                return (
                  <div key={action} className="border border-border-accent p-2 sm:p-3 flex flex-col gap-1">
                    <p className="font-pixel text-purple text-base sm:text-lg">{count}</p>
                    <p className="text-xs text-muted truncate">{label}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted">No actions recorded today.</p>
          )}

          {activity.recentLogs.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Recent Actions</p>
              <div className="border border-border-accent p-3 flex flex-col gap-1 max-h-40 overflow-y-auto">
                {activity.recentLogs.map((log) => (
                  <p key={log.id} className="text-xs text-muted font-mono">{fmtLog(log)}</p>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Incident modal ── */}
      <IncidentModal
        open={incidentOpen}
        onClose={() => setIncidentOpen(false)}
        eventId={eventId}
      />
    </div>
  );
}
