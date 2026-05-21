
import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { eventsApi, qrApi, attendanceApi, replacementsApi, opsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';

// ─── Shared sub-components ────────────────────────────────────────────────────

function StatusRow({ icon, label, done }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`text-sm ${done ? 'text-green-400' : 'text-muted'}`}>{done ? '✓' : '○'}</span>
      <span className={`text-xs ${done ? 'text-green-400' : 'text-muted'}`}>{label}</span>
    </div>
  );
}

function ParticipantCard({ d, borderClass = 'border-green-700', bg = 'bg-[rgba(0,60,20,0.25)]' }) {
  return (
    <div className={`border ${borderClass} ${bg} rounded-sm p-4 flex flex-col gap-1.5`}>
      <p className="font-pixel text-sm leading-snug">{d.fullName || '—'}</p>
      <p className="text-xs text-purple-2 tracking-wider">{d.htpId}</p>
      {d.collegeName && <p className="text-xs text-muted">{d.collegeName}</p>}
      {d.userType && (
        <span className={`badge text-xs w-fit mt-0.5 ${d.userType === 'STUDENT' ? 'badge-purple' : 'badge-yellow'}`}>
          {d.userType === 'STUDENT' ? 'Student' : 'Professional'}
        </span>
      )}
    </div>
  );
}

function ActionBtn({ onClick, disabled, loading, label, variant = 'primary', icon }) {
  const cls = variant === 'primary'
    ? 'btn-primary text-sm py-4 w-full'
    : variant === 'secondary'
    ? 'btn-secondary text-sm py-4 w-full'
    : 'btn-danger text-sm py-4 w-full';
  return (
    <button onClick={onClick} disabled={disabled || loading} className={cls}>
      {loading ? (
        <span className="flex items-center justify-center gap-2">
          <span className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
          Processing...
        </span>
      ) : (
        <span>{icon && `${icon} `}{label}</span>
      )}
    </button>
  );
}

// ─── Screen: Participant Verified ─────────────────────────────────────────────
function VerifiedScreen({ d, onMarkPresent, onWristband, onBadge, onNext, marked, wristbanded, badged, actionLoading }) {
  return (
    <div className="flex flex-col gap-5">
      {/* Status header */}
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0 ${marked ? 'bg-green-900/50 border border-green-700' : 'bg-yellow-900/40 border border-yellow-700'}`}>
          {marked ? '✓' : ''}
        </div>
        <div>
          <p className="font-pixel text-green-400 text-sm">PARTICIPANT VERIFIED</p>
          <p className="text-xs text-muted">{marked ? 'Attendance confirmed' : 'Identity confirmed — confirm attendance'}</p>
        </div>
      </div>

      {/* Identity card */}
      <ParticipantCard d={d} />

      {/* Team context */}
      {d.team && (
        <div className="border border-border-accent rounded-sm p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-purple-2 uppercase tracking-widest">Team</p>
            <span className="text-xs text-muted">{d.team.presentCount}/{d.team.size} present</span>
          </div>
          <p className="font-pixel text-xs">{d.team.name}</p>
          <div className="flex flex-col gap-1 mt-1">
            {d.team.members.map((m) => (
              <div key={m.htpId} className="flex items-center justify-between text-xs gap-2">
                <span className="flex items-center gap-1.5 text-muted min-w-0 flex-1">
                  <span className="truncate">{m.fullName || m.htpId}</span>
                  {m.isLeader && <span className="badge-purple text-xs shrink-0">Leader</span>}
                </span>
                <span className={`shrink-0 ${m.present ? 'text-green-400' : 'text-red-400'}`}>
                  {m.present ? '✓' : '○'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Event history */}
      {d.registrations?.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Event History</p>
          <div className="flex flex-col gap-1">
            {d.registrations.map((r) => (
              <div key={r.eventName} className="flex items-center gap-2 text-xs text-muted">
                <span className={r.attended ? 'text-green-400' : 'text-muted'}>{r.attended ? '✓' : '○'}</span>
                <span>{r.eventName}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status checklist */}
      <div className="border border-border-accent rounded-sm p-3 flex flex-col gap-1.5">
        <StatusRow icon="✓" label="Identity Verified" done={true} />
        <StatusRow icon="✓" label="Attendance Confirmed" done={marked} />
        {marked && <StatusRow icon="✓" label="Wristband Issued" done={wristbanded} />}
        {marked && <StatusRow icon="✓" label="Stickers Issued" done={badged} />}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2.5">
        {!marked && (
          <ActionBtn onClick={onMarkPresent} loading={actionLoading === 'mark'} label="Mark Present" icon="✓" />
        )}
        {marked && !wristbanded && (
          <ActionBtn onClick={onWristband} loading={actionLoading === 'wristband'} label="Issue Wristband" icon="✓" />
        )}
        {marked && !badged && (
          <ActionBtn onClick={onBadge} loading={actionLoading === 'badge'} label="Issue Stickers" icon="✓" variant="secondary" />
        )}
        <ActionBtn onClick={onNext} label="Scan Next" icon="" variant={marked ? 'secondary' : 'primary'} />
      </div>
    </div>
  );
}

// ─── On-the-spot Replacement Form ─────────────────────────────────────────────
// Collects replacement person's details, submits request with reason.
// Admin approves → replacement gets a HTP-TEMP-XXXX ID and can attend.
function ReplacementForm({ absentMember, eventId, onBack, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', college: '', reason: '' });
  const [submitting, setSubmitting] = useState(false);
  const { error: toastError } = useToast();

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit() {
    if (!form.name.trim()) { toastError('Replacement name is required'); return; }
    setSubmitting(true);
    try {
      await replacementsApi.request({
        eventId,
        originalUserId: absentMember.userId,
        replacementEmail: form.email.trim() || undefined,
        reason: [
          `Replacement for: ${absentMember.fullName || absentMember.htpId}`,
          `Replacement person: ${form.name.trim()}`,
          form.email ? `Email: ${form.email}` : '',
          form.phone ? `Phone: ${form.phone}` : '',
          form.college ? `College: ${form.college}` : '',
          form.reason ? `Reason: ${form.reason}` : 'Absent on event day',
        ].filter(Boolean).join(' | '),
      });
      onDone();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to submit replacement');
    } finally { setSubmitting(false); }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0 bg-yellow-900/40 border border-yellow-700"></div>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">REPLACEMENT REQUEST</p>
          <p className="text-xs text-muted">On-the-spot replacement</p>
        </div>
      </div>

      {/* Absent member info */}
      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] rounded-sm p-4 flex flex-col gap-1">
        <p className="text-xs text-muted">Replacing:</p>
        <p className="font-pixel text-sm">{absentMember.fullName || absentMember.htpId}</p>
        <p className="text-xs text-purple-2">{absentMember.htpId}</p>
      </div>

      {/* Replacement person details */}
      <div className="flex flex-col gap-3">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Replacement Person Details</p>
        <input
          className="input text-sm py-3"
          placeholder="Full Name *"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          autoFocus
        />
        <input
          className="input text-sm py-3"
          placeholder="Email (if registered on platform)"
          value={form.email}
          onChange={(e) => set('email', e.target.value)}
          type="email"
        />
        <input
          className="input text-sm py-3"
          placeholder="Phone Number"
          value={form.phone}
          onChange={(e) => set('phone', e.target.value)}
        />
        <input
          className="input text-sm py-3"
          placeholder="College / Organization"
          value={form.college}
          onChange={(e) => set('college', e.target.value)}
        />
        <input
          className="input text-sm py-3"
          placeholder="Reason for replacement (optional)"
          value={form.reason}
          onChange={(e) => set('reason', e.target.value)}
        />
      </div>

      {/* Info note */}
      <div className="border border-border-accent rounded-sm p-3">
        <p className="text-xs text-muted">After submission, admin will review and approve. Once approved, a <span className="text-purple-2">HTP-TEMP-XXXX</span> ID is generated for the replacement participant.</p>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2.5">
        <ActionBtn
          onClick={handleSubmit}
          loading={submitting}
          disabled={!form.name.trim()}
          label="Submit Replacement Request"
          icon=""
        />
        <ActionBtn onClick={onBack} label="← Back to Roster" variant="secondary" />
      </div>
    </div>
  );
}

// ─── Screen: Team Roster ──────────────────────────────────────────────────────
function TeamRosterScreen({ d, eventId, onNext, onError }) {
  const [members, setMembers] = useState(() =>
    d.team.members.map((m) => ({ ...m, markedPresent: m.present }))
  );
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [replacementTarget, setReplacementTarget] = useState(null);
  const { ops, warn, error: toastError } = useToast();

  const allAlreadyPresent = d.team.members.every((m) => m.present);

  function toggle(userId) {
    if (allAlreadyPresent) return; // read-only if all already present
    setMembers((prev) => prev.map((m) => m.userId === userId ? { ...m, markedPresent: !m.markedPresent } : m));
  }

  async function confirmAttendance() {
    setSaving(true);
    try {
      const payload = members.filter((m) => m.registrationId).map((m) => ({ registrationId: m.registrationId, present: m.markedPresent }));
      await attendanceApi.markTeamMembers({ eventId, members: payload });
      setConfirmed(true);
      ops(`Team ${d.team.name} — ${members.filter(m => m.markedPresent).length}/${members.length} confirmed`);
    } catch (e) {
      onError(e.response?.data?.error?.message || 'Failed to confirm attendance');
    } finally { setSaving(false); }
  }

  async function handleWristband(attendanceId, userId) {
    setActionLoading(`wristband-${userId}`);
    try {
      await attendanceApi.markWristband(attendanceId);
      setMembers((prev) => prev.map((m) => m.userId === userId ? { ...m, wristbandIssued: true } : m));
      ops('Wristband issued');
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
    finally { setActionLoading(null); }
  }

  async function handleBadge(attendanceId, userId) {
    setActionLoading(`badge-${userId}`);
    try {
      await attendanceApi.markBadge(attendanceId);
      setMembers((prev) => prev.map((m) => m.userId === userId ? { ...m, badgeIssued: true } : m));
      ops('Stickers issued');
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
    finally { setActionLoading(null); }
  }

  const presentCount = members.filter((m) => m.markedPresent).length;
  const absentCount = members.length - presentCount;
  const absentMembers = members.filter((m) => !m.markedPresent);

  // ── Replacement sub-screen ──────────────────────────────────────────────────
  if (replacementTarget) {
    return (
      <ReplacementForm
        absentMember={replacementTarget}
        eventId={eventId}
        onBack={() => setReplacementTarget(null)}
        onDone={() => { setReplacementTarget(null); warn('Replacement submitted — awaiting admin approval'); }}
      />
    );
  }

  // ── Post-confirmation screen (or all-already-present re-scan) ─────────────────
  if (confirmed || allAlreadyPresent) {
    const presentMembers = members.filter((m) => m.markedPresent || m.present);
    const absentMembersPost = members.filter((m) => !m.markedPresent && !m.present);

    return (
      <div className="flex flex-col gap-5">
        {/* Header */}
        <div className="border-l-4 border-green-500 pl-4">
          <p className="font-pixel text-green-400 text-sm">{allAlreadyPresent && !confirmed ? 'ALL PRESENT' : 'ATTENDANCE CONFIRMED'}</p>
          <p className="text-xs text-muted mt-1">Team: {d.team.name} · {presentMembers.length}/{members.length} present</p>
        </div>

        {/* Present members with wristband/stickers per member */}
        <div className="flex flex-col gap-2">
          <p className="text-xs text-green-400 font-pixel uppercase tracking-widest">Present</p>
          {presentMembers.map((m) => (
            <div key={m.userId} className="border border-green-800/40 rounded-sm p-3 bg-green-900/5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex flex-col gap-0.5">
                  <p className="text-xs font-pixel">{m.fullName || m.htpId}</p>
                  <p className="text-xs text-muted">{m.htpId}</p>
                </div>
                {m.isLeader && <span className="badge-purple text-xs shrink-0">Leader</span>}
              </div>
              {m.markedBy && (
                <p className="text-xs text-muted">Marked by: <span className="text-purple-2">{m.markedBy}</span></p>
              )}
              {m.markedAt && (
                <p className="text-xs text-muted">At: {new Date(m.markedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
              )}
              {m.attendanceId && (
                <div className="flex gap-2 mt-1">
                  {!m.wristbandIssued ? (
                    <button onClick={() => handleWristband(m.attendanceId, m.userId)} disabled={actionLoading === `wristband-${m.userId}`} className="btn-primary text-xs px-3 py-1.5 flex-1">
                      {actionLoading === `wristband-${m.userId}` ? '...' : 'Wristband'}
                    </button>
                  ) : <span className="text-xs text-green-400">Wristband issued</span>}
                  {!m.badgeIssued ? (
                    <button onClick={() => handleBadge(m.attendanceId, m.userId)} disabled={actionLoading === `badge-${m.userId}`} className="btn-secondary text-xs px-3 py-1.5 flex-1">
                      {actionLoading === `badge-${m.userId}` ? '...' : 'Stickers'}
                    </button>
                  ) : <span className="text-xs text-green-400">Stickers issued</span>}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Absent members — offer replacement */}
        {absentMembersPost.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-red-400 font-pixel uppercase tracking-widest">Absent</p>
            {absentMembersPost.map((m) => (
              <div key={m.userId} className="flex items-center justify-between border border-red-800/40 rounded-sm p-3 bg-red-900/5">
                <div className="flex flex-col gap-0.5">
                  <p className="text-xs font-pixel">{m.fullName || m.htpId}</p>
                  <p className="text-xs text-muted">{m.htpId}</p>
                </div>
                <button onClick={() => setReplacementTarget(m)} className="text-xs text-yellow-400 border border-yellow-800 px-3 py-2 rounded-sm hover:bg-yellow-900/20 transition-colors font-pixel uppercase tracking-wider">
                  Replace
                </button>
              </div>
            ))}
          </div>
        )}

        <ActionBtn onClick={onNext} label="Scan Next" variant="primary" />
      </div>
    );
  }

  // ── Main roster screen ──────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">

      {/* Team identity header */}
      <div className="border-l-4 border-purple pl-4">
        <p className="font-pixel text-purple-2 text-sm">TEAM VERIFIED</p>
        <p className="font-pixel text-text text-base mt-1">{d.team.name}</p>
        <p className="text-xs text-muted mt-0.5">Event: {d.team.name} · {d.team.size} members</p>
      </div>

      {/* Leader absent warning */}
      {d.team.isLeaderAbsent && (
        <div className="border border-yellow-800 bg-yellow-900/15 rounded-sm p-3">
          <p className="text-xs text-yellow-400">Leader {d.team.leaderName || d.team.leaderHtpId} is absent</p>
        </div>
      )}

      {/* Registered Members */}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-purple-2 font-pixel uppercase tracking-widest">Registered Members</p>
        <div className="border border-border-accent rounded-sm p-3 flex flex-col gap-1.5">
          {members.map((m) => (
            <div key={m.userId} className="flex items-center gap-2 text-xs">
              <span className={m.markedPresent ? 'text-green-400' : 'text-muted'}>[{m.markedPresent ? '✓' : ' '}]</span>
              <span className="text-text">{m.fullName || m.htpId}</span>
              {m.isLeader && <span className="badge-purple text-xs">Leader</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Present Today — tap to toggle */}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-purple-2 font-pixel uppercase tracking-widest">Present Today — Tap to Toggle</p>
        <div className="flex flex-col gap-1.5">
          {members.map((m) => (
            <button
              key={m.userId}
              onClick={() => toggle(m.userId)}
              className={`flex items-center justify-between p-3 sm:p-4 border rounded-sm text-xs transition-all duration-150 active:scale-[0.98] ${
                m.markedPresent
                  ? 'border-green-700 bg-green-900/15'
                  : 'border-red-800/50 bg-red-900/8'
              }`}
            >
              <span className="flex flex-col items-start gap-0.5 min-w-0 flex-1">
                <span className="font-pixel text-xs flex items-center gap-1.5 flex-wrap">
                  <span className="truncate">{m.fullName || m.htpId}</span>
                  {m.isLeader && <span className="badge-purple text-xs shrink-0">Leader</span>}
                </span>
                <span className="text-muted text-xs">{m.htpId}</span>
              </span>
              <span className={`text-xl font-bold shrink-0 ml-2 ${m.markedPresent ? 'text-green-400' : 'text-red-400/60'}`}>
                {m.markedPresent ? '✓' : '✗'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Attendance Summary */}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-purple-2 font-pixel uppercase tracking-widest">Attendance Summary</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="border border-green-700 bg-green-900/10 rounded-sm p-3 text-center">
            <p className="font-pixel text-green-400 text-lg">{presentCount}</p>
            <p className="text-xs text-muted">Present</p>
          </div>
          <div className="border border-red-800/60 bg-red-900/10 rounded-sm p-3 text-center">
            <p className="font-pixel text-red-400 text-lg">{absentCount}</p>
            <p className="text-xs text-muted">Absent</p>
          </div>
        </div>
        {/* Progress bar */}
        <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
          <div
            className="h-full bg-green-500 transition-all duration-300"
            style={{ width: members.length ? `${(presentCount / members.length) * 100}%` : '0%' }}
          />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-col gap-2.5">
        <ActionBtn
          onClick={confirmAttendance}
          loading={saving}
          disabled={presentCount === 0}
          label={`Confirm Attendance (${presentCount} Present)`}
        />
        {absentCount > 0 && (
          <button
            onClick={() => setReplacementTarget(absentMembers[0])}
            className="border border-yellow-800/60 text-yellow-400 text-xs font-pixel py-3 w-full uppercase tracking-widest hover:bg-yellow-900/20 transition-colors rounded-sm"
          >
            Request Replacement
          </button>
        )}
        {presentCount > 0 && presentCount < members.length && (
          <button
            onClick={confirmAttendance}
            disabled={saving}
            className="border border-border-accent text-muted text-xs font-pixel py-3 w-full uppercase tracking-widest hover:text-text hover:border-purple-2 transition-colors rounded-sm"
          >
            Proceed With {presentCount} Members
          </button>
        )}
        <ActionBtn onClick={onNext} label="Skip" variant="secondary" />
      </div>
    </div>
  );
}

// ─── Screen: Already Checked In ───────────────────────────────────────────────
function AlreadyCheckedInScreen({ d, onWristband, onBadge, onNext, wristbanded, badged, actionLoading }) {
  const time = d.checkedInAt
    ? new Date(d.checkedInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    : '—';
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0 bg-yellow-900/40 border border-yellow-700"></div>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">ALREADY CHECKED IN</p>
          <p className="text-xs text-muted">Duplicate scan detected</p>
        </div>
      </div>

      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] rounded-sm p-4 flex flex-col gap-1.5">
        <p className="font-pixel text-sm">{d.fullName || '—'}</p>
        <p className="text-xs text-purple-2 tracking-wider">{d.htpId}</p>
        <div className="flex items-center gap-2 mt-1 pt-1 border-t border-yellow-900/40">
          <span className="text-xs text-muted">Checked in:</span>
          <span className="text-xs text-yellow-400 font-pixel">{time}</span>
        </div>
        {d.markedBy && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">Marked by:</span>
            <span className="text-xs text-purple-2">{d.markedBy}</span>
          </div>
        )}
      </div>

      {d.team && (
        <div className="border border-border-accent rounded-sm p-3 flex items-center justify-between">
          <p className="text-xs text-purple-2">Team: {d.team.name}</p>
          <p className="text-xs text-muted">{d.team.presentCount}/{d.team.size} present</p>
        </div>
      )}

      <div className="border border-border-accent rounded-sm p-3 flex flex-col gap-1.5">
        <StatusRow label="Attendance Confirmed" done={true} />
        <StatusRow label="Wristband Issued" done={wristbanded ?? d.wristbandIssued} />
        <StatusRow label="Stickers Issued" done={badged ?? d.badgeIssued} />
      </div>

      <div className="flex flex-col gap-2.5">
        {!(wristbanded ?? d.wristbandIssued) && d.attendanceId && (
          <ActionBtn onClick={onWristband} loading={actionLoading === 'wristband'} label="Issue Wristband" icon="✓" />
        )}
        {!(badged ?? d.badgeIssued) && d.attendanceId && (
          <ActionBtn onClick={onBadge} loading={actionLoading === 'badge'} label="Issue Stickers" icon="✓" variant="secondary" />
        )}
        <ActionBtn onClick={onNext} label="Scan Next" icon="" variant="secondary" />
      </div>
    </div>
  );
}

// ─── Screen: Duplicate Active Scan ───────────────────────────────────────────
function DuplicateActiveScanScreen({ d, onNext, eventId }) {
  const [escalating, setEscalating] = useState(false);
  const { ops, error: toastError } = useToast();
  async function escalate() {
    setEscalating(true);
    try {
      await opsApi.createIncident({ title: `Duplicate QR — ${d.htpId || 'unknown'}`, description: `Active at desk "${d.otherDesk}" and "${d.currentDesk}". Possible replay.`, severity: 'HIGH', eventId: eventId || undefined });
      ops('Incident escalated');
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
    finally { setEscalating(false); }
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0 bg-red-900/40 border border-red-700"></div>
        <div>
          <p className="font-pixel text-red-400 text-sm">DUPLICATE QR DETECTED</p>
          <p className="text-xs text-muted">Same QR active at another desk</p>
        </div>
      </div>
      <div className="border border-red-700 bg-red-900/10 rounded-sm p-4 flex flex-col gap-2">
        {d.htpId && <p className="font-pixel text-sm">{d.htpId}</p>}
        <div className="flex flex-col gap-1 pt-1 border-t border-red-900/40">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Active at:</span>
            <span className="text-red-400">{d.otherDesk}</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">This desk:</span>
            <span className="text-yellow-400">{d.currentDesk}</span>
          </div>
        </div>
        <p className="text-xs text-muted mt-1">Do not process. Possible replay attack.</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <ActionBtn onClick={escalate} loading={escalating} label="Escalate to Admin" icon="" variant="danger" />
        <ActionBtn onClick={onNext} label="Scan Next" icon="" variant="secondary" />
      </div>
    </div>
  );
}

// ─── Screen: Access Denied ────────────────────────────────────────────────────
function DeniedScreen({ reason, onNext }) {
  const isLocked = reason?.toLowerCase().includes('locked');
  const isRevoked = reason?.toLowerCase().includes('revoked');
  const isExpired = reason?.toLowerCase().includes('expired');
  const icon = isLocked ? '' : '';
  const color = isLocked ? 'text-purple-2' : 'text-red-400';
  const borderColor = isLocked ? 'border-purple' : 'border-red-700';
  const bgColor = isLocked ? 'bg-purple/10' : 'bg-red-900/10';
  const label = isLocked ? 'ATTENDANCE LOCKED' : isRevoked ? 'QR REVOKED' : isExpired ? 'QR EXPIRED' : 'ACCESS DENIED';
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0 ${bgColor} border ${borderColor}`}>{icon}</div>
        <div>
          <p className={`font-pixel text-sm ${color}`}>{label}</p>
          <p className="text-xs text-muted">{reason}</p>
        </div>
      </div>
      <ActionBtn onClick={onNext} label="Scan Next" icon="" />
    </div>
  );
}

// ─── Main scanner ─────────────────────────────────────────────────────────────
export default function OpsQrScanner() {
  const scannerRef    = useRef(null);
  const processingRef = useRef(false);
  const eventIdRef    = useRef('');
  const pendingStartRef = useRef(false);
  const { ops, warn, critical, error: toastError } = useToast();

  const [events, setEvents]       = useState([]);
  const [eventId, setEventId]     = useState('');
  const [scanning, setScanning]   = useState(false);
  const [screen, setScreen]       = useState(null);
  const [initError, setInitError] = useState('');
  const [actionLoading, setActionLoading] = useState('');

  useEffect(() => { eventIdRef.current = eventId; }, [eventId]);

  useEffect(() => {
    eventsApi.list().then((r) => {
      const evs = r.data.data.events;
      setEvents(evs);
      if (evs.length) { setEventId(evs[0].id); eventIdRef.current = evs[0].id; }
    });
    return () => { _stopCamera(); };
  }, []); // eslint-disable-line

  useEffect(() => {
    if (!scanning || !pendingStartRef.current) return;
    pendingStartRef.current = false;
    _doStart();
  }, [scanning]); // eslint-disable-line

  async function _stopCamera() {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); } catch { /* ignore */ }
      try { scannerRef.current.clear(); } catch { /* ignore */ }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  async function _doStart() {
    if (!eventIdRef.current) return;
    const scanner = new Html5Qrcode('qr-reader');
    scannerRef.current = scanner;
    try {
      const qrboxFn = (w, h) => {
        const size = Math.floor(Math.min(w, h) * 0.90);
        return { width: size, height: size };
      };
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 5, qrbox: qrboxFn, aspectRatio: 1.0, disableFlip: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } },
        (decodedText) => {
          console.log('QR DETECTED:', decodedText.slice(0, 60));
          if (processingRef.current) return;
          processingRef.current = true;
          _stopCamera();
          processQr(decodedText);
        },
        (err) => { if (Math.random() < 0.02) console.log('QR decode frame fail:', err); }
      );
    } catch {
      setInitError('Camera access denied or unavailable. Check browser permissions.');
      setScanning(false);
      scannerRef.current = null;
    }
  }

  const startScanner = useCallback(() => {
    if (!eventIdRef.current) { setInitError('Select an event first'); return; }
    setInitError('');
    setScreen(null);
    processingRef.current = false;
    pendingStartRef.current = true;
    setScanning(true);
  }, []); // eslint-disable-line

  async function processQr(token) {
    const rawToken = token.trim();
    console.log('Processing QR, length:', rawToken.length, 'prefix:', rawToken.slice(0, 12));
    try {
      const r = await qrApi.scan({ token: rawToken, eventId: eventIdRef.current });
      const d = r.data.data;
      switch (d.state) {
        case 'ALREADY_CHECKED_IN':
          setScreen({ type: 'ALREADY_CHECKED_IN', data: d, wristbanded: null, badged: null });
          warn(`Already checked in — ${d.htpId || 'participant'}`);
          break;
        case 'DUPLICATE_ACTIVE_SCAN':
          setScreen({ type: 'DUPLICATE_ACTIVE_SCAN', data: d });
          critical('Duplicate QR — possible replay attack');
          break;
        case 'TEAM_ROSTER':
        case 'TEAM_ALL_PRESENT':
        case 'TEAM_NONE_PRESENT':
        case 'TEAM_PARTIAL':
        case 'TEAM_LEADER_ABSENT':
          setScreen({ type: 'TEAM_ROSTER', data: d });
          if (d.state === 'TEAM_ALL_PRESENT') ops(`Team ${d.team?.name} — all present`);
          else if (d.state === 'TEAM_LEADER_ABSENT') warn(`Team ${d.team?.name} — leader absent`);
          else warn(`Team ${d.team?.name} — ${d.team?.presentCount ?? 0}/${d.team?.size ?? '?'} present`);
          break;
        case 'TEAM_VERIFIED':
          setScreen({ type: 'VERIFIED', data: d, marked: false, wristbanded: false, badged: false });
          ops(`${d.htpId} — identity verified`);
          break;
        case 'PARTIAL_TEAM':
          setScreen({ type: 'VERIFIED', data: d, marked: false, wristbanded: false, badged: false });
          warn(`${d.htpId} verified — partial team`);
          break;
        case 'VERIFIED':
        default:
          setScreen({ type: 'VERIFIED', data: d, marked: false, wristbanded: false, badged: false });
          ops(`✓ ${d.htpId || 'Participant'} — identity verified`);
          break;
      }
    } catch (e) {
      const reason = e.response?.data?.error?.message || 'QR verification failed';
      setScreen({ type: 'DENIED', reason });
      critical(`${reason}`);
    }
  }

  async function handleMarkPresent() {
    const registrationId = screen?.data?.registrationId;
    if (!registrationId) return;
    setActionLoading('mark');
    try {
      const r = await attendanceApi.mark({ registrationId, status: 'PRESENT' });
      const attendanceId = r.data.data.attendance?.id;
      setScreen((s) => ({ ...s, marked: true, data: { ...s.data, attendanceId } }));
      ops(`✓ ${screen.data.htpId || 'Participant'} — attendance confirmed`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to mark present');
    } finally { setActionLoading(''); }
  }

  async function handleWristband() {
    const attendanceId = screen?.data?.attendanceId;
    if (!attendanceId) { toastError('Mark present first'); return; }
    setActionLoading('wristband');
    try {
      await attendanceApi.markWristband(attendanceId);
      setScreen((s) => ({ ...s, wristbanded: true }));
      ops(`✓ Wristband issued — ${screen.data.htpId || 'participant'}`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to issue wristband');
    } finally { setActionLoading(''); }
  }

  async function handleBadge() {
    const attendanceId = screen?.data?.attendanceId;
    if (!attendanceId) return;
    setActionLoading('badge');
    try {
      await attendanceApi.markBadge(attendanceId);
      setScreen((s) => ({ ...s, badged: true }));
      ops(`✓ Badge issued — ${screen.data.htpId || 'participant'}`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to issue badge');
    } finally { setActionLoading(''); }
  }

  function handleNext() { setScreen(null); setInitError(''); startScanner(); }

  const accentColor = {
    VERIFIED:             'border-green-700',
    TEAM_ROSTER:          'border-purple',
    ALREADY_CHECKED_IN:   'border-yellow-700',
    DUPLICATE_ACTIVE_SCAN:'border-red-700',
    DENIED:               'border-red-700',
  }[screen?.type] ?? 'border-border-accent';

  return (
    <div className="w-full max-w-md mx-auto px-3 sm:px-4 flex flex-col gap-4 pb-8">

      {/* ── Header ── */}
      <div className="pt-1">
        <Link to="/ops" className="text-xs text-purple-2 hover:text-muted">← OPS Dashboard</Link>
        <p className="kicker">Moderations</p>
        <h1 className="glow-title mt-0.5 text-2xl">QR Scanner</h1>
      </div>

      {/* ── Event selector ── */}
      <CyberSelect
        value={eventId}
        onChange={(v) => { setEventId(v); eventIdRef.current = v; }}
        options={events.map((ev) => ({ value: ev.id, label: ev.name }))}
        placeholder="Select event"
      />

      {/* ── Attendance lock check ── */}
      {(() => {
        const selectedEvent = events.find(e => e.id === eventId);
        const isLocked = selectedEvent?.isLocked;
        if (isLocked) return (
          <div className="border border-red-700 bg-red-900/10 rounded-sm p-4 text-center">
            <p className="text-red-400 text-sm font-pixel">Attendance is locked for this event. Scanning disabled.</p>
          </div>
        );
        return null;
      })()}

      {/* ── Camera viewport ──
          Must stay in DOM with real dimensions before scanner.start() is called.
          Use height:0 / overflow:hidden instead of display:none. */}
      <div
        id="qr-reader"
        className="w-full border border-border-accent bg-bg overflow-hidden rounded-sm"
        style={{ height: scanning ? 'auto' : 0, minHeight: scanning ? 280 : 0 }}
      />

      {/* ── Start button ── */}
      {!scanning && !screen && !events.find(e => e.id === eventId)?.isLocked && (
        <button onClick={startScanner} className="btn-primary text-base py-5 w-full">
          Start Scanning
        </button>
      )}

      {/* ── Emergency stop ── */}
      {scanning && !screen && (
        <button onClick={_stopCamera} className="btn-secondary text-xs py-3 w-full">
          Stop Camera
        </button>
      )}

      {/* ── Camera error ── */}
      {initError && (
        <div className="border border-red-800 bg-red-900/10 rounded-sm p-3">
          <p className="text-red-400 text-xs text-center">{initError}</p>
        </div>
      )}

      {/* ── Result card ── */}
      {screen && (
        <div className={`card border ${accentColor} p-3 sm:p-4 md:p-5 overflow-hidden`}>
          {screen.type === 'VERIFIED' && (
            <VerifiedScreen
              d={screen.data} marked={screen.marked}
              wristbanded={screen.wristbanded} badged={screen.badged}
              actionLoading={actionLoading}
              onMarkPresent={handleMarkPresent}
              onWristband={handleWristband}
              onBadge={handleBadge}
              onNext={handleNext}
            />
          )}
          {screen.type === 'TEAM_ROSTER' && (
            <TeamRosterScreen d={screen.data} eventId={eventId} onNext={handleNext} onError={(msg) => toastError(msg)} />
          )}
          {screen.type === 'ALREADY_CHECKED_IN' && (
            <AlreadyCheckedInScreen
              d={screen.data} wristbanded={screen.wristbanded} badged={screen.badged}
              actionLoading={actionLoading}
              onWristband={handleWristband}
              onBadge={handleBadge}
              onNext={handleNext}
            />
          )}
          {screen.type === 'DUPLICATE_ACTIVE_SCAN' && (
            <DuplicateActiveScanScreen d={screen.data} eventId={eventId} onNext={handleNext} />
          )}
          {screen.type === 'DENIED' && (
            <DeniedScreen reason={screen.reason} onNext={handleNext} />
          )}
        </div>
      )}
    </div>
  );
}
