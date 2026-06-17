import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { opsApi, attendanceApi, eventsApi, replacementsApi } from '../../api/index.js';
import ParticipantCard from '../../components/operational/ParticipantCard.jsx';
import { useToast } from '../../hooks/useToast.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';

function WalkInModal({ open, onClose, participant, events, onDone }) {
  const [eventId, setEventId] = useState('');
  const [loading, setLoading] = useState(false);
  const { ops, error: toastError } = useToast();

  if (!open || !participant) return null;

  async function handleWalkIn() {
    if (!eventId) return;
    setLoading(true);
    try {
      await opsApi.walkIn({ userId: participant.id, eventId });
      ops(`Walk-in registered - ${participant.htpId}`);
      onDone();
      onClose();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Walk-in failed');
    } finally { setLoading(false); }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="card w-full max-w-sm flex flex-col gap-4 p-6 border-border-accent">
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Walk-In Registration</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-text text-lg leading-none">×</button>
        </div>
        <div className="border border-border-accent p-3 flex flex-col gap-1">
          <p className="font-pixel text-xs">{participant.profile?.fullName || participant.email}</p>
          <p className="text-xs text-purple-2">{participant.htpId}</p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Select Event</p>
          <CyberSelect
            value={eventId}
            onChange={(v) => setEventId(v)}
            options={[
              { value: '', label: 'Choose event...' },
              ...events.map((ev) => ({ value: ev.id, label: `${ev.name} (${ev.day})` })),
            ]}
            placeholder="Choose event..."
            autoFocus
          />
        </div>
        <p className="text-xs text-muted">
          This will register the participant and immediately mark them as{' '}
          <span className="text-green-400">PRESENT</span>.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={handleWalkIn} disabled={loading || !eventId} className="btn-primary text-xs px-4 py-2 flex-1">
            {loading ? '…' : 'Confirm Walk-In'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
        </div>
      </div>
    </div>
  );
}

function IncidentModal({ participant, events, onClose, onDone }) {
  const [form, setForm] = useState({
    title: `Incident involving ${participant?.profile?.fullName || participant?.htpId || 'participant'}`,
    description: '',
    severity: 'LOW',
    eventId: '',
  });
  const [saving, setSaving] = useState(false);
  const { error: toastError } = useToast();

  async function submit() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await opsApi.createIncident({
        title: form.title,
        description: form.description,
        severity: form.severity,
        eventId: form.eventId || undefined,
      });
      onDone();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to create incident');
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card w-full max-w-sm flex flex-col gap-4 p-5 border-red-800">
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-red-400 uppercase tracking-widest">Escalate Incident</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-text text-lg leading-none">×</button>
        </div>
        <div className="border border-border-accent p-3 flex flex-col gap-0.5">
          <p className="font-pixel text-xs">{participant?.profile?.fullName || participant?.email}</p>
          <p className="text-xs text-purple-2">{participant?.htpId}</p>
        </div>
        <input className="input text-xs py-3" placeholder="Title *" value={form.title}
          onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))} />
        <textarea className="input text-xs py-3 resize-none" rows={3} placeholder="Description"
          value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} />
        <CyberSelect value={form.severity} onChange={(v) => setForm(f => ({ ...f, severity: v }))}
          options={['LOW','MEDIUM','HIGH','CRITICAL'].map((s) => ({ value: s, label: s }))} />
        <CyberSelect value={form.eventId} onChange={(v) => setForm(f => ({ ...f, eventId: v }))}
          options={[{ value: '', label: 'No specific event' }, ...events.map((ev) => ({ value: ev.id, label: ev.name }))]} />
        <div className="flex gap-2">
          <button type="button" onClick={submit} disabled={saving || !form.title.trim()} className="btn-danger text-xs py-3 flex-1">
            {saving ? '…' : 'Escalate'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs py-3 flex-1">Cancel</button>
        </div>
      </div>
    </div>
  );
}

function ReplacementModal({ participant, registration, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const { error: toastError } = useToast();

  async function submit() {
    setSaving(true);
    try {
      await replacementsApi.request({
        eventId: registration.event.id,
        originalUserId: participant.id,
        reason: reason || 'Absent on event day - replacement requested by OPS',
      });
      onDone();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to request replacement');
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card w-full max-w-sm flex flex-col gap-4 p-5 border-yellow-800">
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-yellow-400 uppercase tracking-widest">Request Replacement</p>
          <button type="button" onClick={onClose} className="text-muted hover:text-text text-lg leading-none">×</button>
        </div>
        <div className="border border-border-accent p-3 flex flex-col gap-0.5">
          <p className="font-pixel text-xs">{participant?.profile?.fullName || participant?.email}</p>
          <p className="text-xs text-purple-2">{participant?.htpId}</p>
          <p className="text-xs text-muted">Event: {registration?.event?.name}</p>
        </div>
        <p className="text-xs text-muted">Admin must approve before the replacement can check in.</p>
        <textarea className="input text-xs py-3 resize-none" rows={2} placeholder="Reason (optional)"
          value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex gap-2">
          <button type="button" onClick={submit} disabled={saving} className="btn-primary text-xs py-3 flex-1">
            {saving ? '…' : 'Submit Request'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs py-3 flex-1">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default function OpsLookup() {
  const [query, setQuery]           = useState('');
  const [results, setResults]       = useState([]);
  const [loading, setLoading]       = useState(false);
  const [actionId, setActionId]     = useState(null);
  const [errors, setErrors]         = useState({});
  const [events, setEvents]         = useState([]);
  const [walkInTarget, setWalkInTarget] = useState(null);
  const [incidentTarget, setIncidentTarget] = useState(null); // { participant, eventId }
  const [replacementTarget, setReplacementTarget] = useState(null); // { participant, registration }
  const debounceRef = useRef(null);
  const { ops, warn, error: toastError } = useToast();

  useEffect(() => {
    eventsApi.list().then((r) => setEvents(r.data.data.events)).catch(() => {});
  }, []);

  function handleSearch(val) {
    setQuery(val);
    clearTimeout(debounceRef.current);
    if (val.length < 2) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await opsApi.lookup(val);
        setResults(r.data.data.participants);
      } catch { /* ignore */ } finally {
        setLoading(false);
      }
    }, 300);
  }

  async function refresh() {
    if (query.length < 2) return;
    const r = await opsApi.lookup(query);
    setResults(r.data.data.participants);
  }

  async function markPresent(registrationId) {
    setActionId(registrationId);
    setErrors((e) => ({ ...e, [registrationId]: '' }));
    try {
      await attendanceApi.mark({ registrationId, status: 'PRESENT' });
      await refresh();
      ops('Attendance confirmed');
    } catch (e) {
      const msg = e.response?.data?.error?.message || 'Failed to mark present';
      setErrors((prev) => ({ ...prev, [registrationId]: msg }));
      toastError(msg);
    } finally { setActionId(null); }
  }

  async function markWristband(attendanceId) {
    setActionId(attendanceId);
    setErrors((e) => ({ ...e, [attendanceId]: '' }));
    // Optimistic update
    setResults((prev) => prev.map((p) => ({
      ...p,
      registrations: p.registrations.map((reg) =>
        reg.attendance?.id === attendanceId
          ? { ...reg, attendance: { ...reg.attendance, wristbandIssued: true } }
          : reg
      ),
    })));
    try {
      await attendanceApi.markWristband(attendanceId);
      await refresh();
      ops('Wristband issued');
    } catch (e) {
      // Rollback
      setResults((prev) => prev.map((p) => ({
        ...p,
        registrations: p.registrations.map((reg) =>
          reg.attendance?.id === attendanceId
            ? { ...reg, attendance: { ...reg.attendance, wristbandIssued: false } }
            : reg
        ),
      })));
      const msg = e.response?.data?.error?.message || 'Failed to issue wristband';
      setErrors((prev) => ({ ...prev, [attendanceId]: msg }));
      toastError(msg);
    } finally { setActionId(null); }
  }

  async function markBadge(attendanceId) {
    setActionId(attendanceId);
    setErrors((e) => ({ ...e, [attendanceId]: '' }));
    setResults((prev) => prev.map((p) => ({
      ...p,
      registrations: p.registrations.map((reg) =>
        reg.attendance?.id === attendanceId
          ? { ...reg, attendance: { ...reg.attendance, badgeIssued: true } }
          : reg
      ),
    })));
    try {
      await attendanceApi.markBadge(attendanceId);
      await refresh();
      ops('Badge issued');
    } catch (e) {
      setResults((prev) => prev.map((p) => ({
        ...p,
        registrations: p.registrations.map((reg) =>
          reg.attendance?.id === attendanceId
            ? { ...reg, attendance: { ...reg.attendance, badgeIssued: false } }
            : reg
        ),
      })));
      const msg = e.response?.data?.error?.message || 'Failed to issue badge';
      setErrors((prev) => ({ ...prev, [attendanceId]: msg }));
      toastError(msg);
    } finally { setActionId(null); }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-lg mx-auto px-3 sm:px-4 md:px-0">
      <Link to="/ops" className="text-xs text-purple-2 hover:text-muted">← OPS Dashboard</Link>
      <div>
        <p className="kicker">Moderations</p>
        <h1 className="glow-title mt-1 text-xl">Participant Lookup</h1>
      </div>

      <input
        className="input text-base py-4"
        placeholder="Search name / HTP-ID / email..."
        value={query}
        onChange={(e) => handleSearch(e.target.value)}
        autoFocus
      />

      {loading && <p className="text-muted text-xs animate-pulse text-center">Searching...</p>}

      <div className="flex flex-col gap-3">
        {results.map((p) => (
          <div key={p.id} className="flex flex-col gap-2">
            <ParticipantCard
              participant={p}
              actionId={actionId}
              onMarkPresent={markPresent}
              onWristband={markWristband}
              onBadge={markBadge}
            />

            {/* Action row — walk-in, replacement request, incident escalation */}
            <div className="flex flex-col sm:flex-row gap-2">
              {/* Walk-in — only when no confirmed registrations */}
              {p.registrations?.every((r) => r.status !== 'CONFIRMED') && (
                <button
                  onClick={() => setWalkInTarget(p)}
                  className="btn-secondary text-xs py-2 w-full sm:w-auto sm:flex-1"
                >
                  + Walk-In
                </button>
              )}

              {/* Replacement request — for confirmed but absent registrations */}
              {p.registrations?.some((r) => r.status === 'CONFIRMED' && !r.attendance) && (
                <button
                  onClick={() => {
                    const reg = p.registrations.find((r) => r.status === 'CONFIRMED' && !r.attendance);
                    setReplacementTarget({ participant: p, registration: reg });
                  }}
                  className="border border-yellow-800 text-yellow-400 text-xs py-2 w-full sm:w-auto sm:flex-1"
                >
                  Request Replacement
                </button>
              )}

              {/* Incident escalation — always available */}
              <button
                onClick={() => setIncidentTarget({ participant: p })}
                className="border border-red-900 text-red-400 text-xs py-2 px-3 w-full sm:w-auto"
              >
                Incident
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Walk-in modal */}
      <WalkInModal
        open={!!walkInTarget}
        onClose={() => setWalkInTarget(null)}
        participant={walkInTarget}
        events={events}
        onDone={refresh}
      />

      {/* Incident escalation modal */}
      {incidentTarget && (
        <IncidentModal
          participant={incidentTarget.participant}
          events={events}
          onClose={() => setIncidentTarget(null)}
          onDone={() => { setIncidentTarget(null); ops('Incident escalated'); }}
        />
      )}

      {/* Replacement request modal */}
      {replacementTarget && (
        <ReplacementModal
          participant={replacementTarget.participant}
          registration={replacementTarget.registration}
          onClose={() => setReplacementTarget(null)}
          onDone={() => { setReplacementTarget(null); warn('Replacement requested'); refresh(); }}
        />
      )}
    </div>
  );
}
