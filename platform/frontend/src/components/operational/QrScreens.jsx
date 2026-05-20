// QR Verification Sub-Screens — all 14 operational flows

// ── Screen 1: Standard Verified ───────────────────────────────────────────────
export function VerifiedScreen({ d, onWristband, onBadge, onNext, wristbanded, badged }) {
  const time = d.markedAt
    ? new Date(d.markedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-green-400 text-sm">VERIFIED</p>
          <p className="text-xs text-muted">You are marked as present</p>
        </div>
      </div>

      {/* Identity */}
      <div className="border border-green-700 bg-[rgba(0,60,20,0.25)] p-4 flex flex-col gap-1">
        <p className="font-pixel text-xs text-text">{d.fullName || '—'}</p>
        <p className="text-xs text-purple-2">{d.htpId}</p>
        {d.collegeName && <p className="text-xs text-muted">{d.collegeName}</p>}
        {d.role && <p className="text-xs text-muted capitalize">{d.role.toLowerCase()}</p>}
        <p className="text-xs text-green-400 mt-1">Checked in at {time}</p>
      </div>

      {/* Registered events */}
      {d.registrations?.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Registered Events</p>
          {d.registrations.map((r) => (
            <p key={r.eventName} className="text-xs text-muted">
              {r.attended ? '✓' : '○'} {r.eventName}
            </p>
          ))}
        </div>
      )}

      {/* Access status */}
      <div className="flex flex-col gap-1">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Access Status</p>
        <p className="text-xs text-green-400">✓ Attendance Marked</p>
        <p className={`text-xs ${wristbanded ? 'text-green-400' : 'text-muted'}`}>
          {wristbanded ? '✓ Wristband Issued' : '○ Wristband Not Issued'}
        </p>
        <p className={`text-xs ${badged ? 'text-green-400' : 'text-muted'}`}>
          {badged ? '✓ Stickers Issued' : '○ Stickers Not Issued'}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {!wristbanded && (
          <button onClick={onWristband} className="btn-primary text-xs py-4 w-full">✓ Issue Wristband</button>
        )}
        {!badged && (
          <button onClick={onBadge} className="btn-secondary text-xs py-4 w-full">✓ Issue Stickers</button>
        )}
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// ── Screen 2: Already Checked In ──────────────────────────────────────────────
export function AlreadyCheckedInScreen({ d, onNext }) {
  const time = d.checkedInAt
    ? new Date(d.checkedInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    : '—';
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">ALREADY CHECKED IN</p>
          <p className="text-xs text-muted">Duplicate scan detected</p>
        </div>
      </div>

      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-4 flex flex-col gap-2">
        <p className="font-pixel text-xs text-text">{d.fullName || '—'}</p>
        <p className="text-xs text-purple-2">{d.htpId}</p>
        <p className="text-xs text-muted">Checked in at: <span className="text-yellow-400">{time}</span></p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Issuance Status</p>
        <p className={`text-xs ${d.wristbandIssued ? 'text-green-400' : 'text-muted'}`}>
          {d.wristbandIssued ? '✓ Wristband Issued' : '○ Wristband Not Issued'}
        </p>
        <p className={`text-xs ${d.badgeIssued ? 'text-green-400' : 'text-muted'}`}>
          {d.badgeIssued ? '✓ Stickers Issued' : '○ Stickers Not Issued'}
        </p>
      </div>

      <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
    </div>
  );
}

// ── Screen 3: Full Team Verified ──────────────────────────────────────────────
export function TeamVerifiedScreen({ d, onConfirm, onWristbands, onNext, confirmed }) {
  const t = d.team;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-green-400 text-sm">TEAM VERIFIED</p>
          <p className="text-xs text-muted">You are marked as present</p>
        </div>
      </div>

      <div className="border border-green-700 bg-[rgba(0,60,20,0.25)] p-4 flex flex-col gap-2">
        <p className="font-pixel text-xs text-green-400">TEAM: {t.name}</p>
        <p className="text-xs text-muted">Size: {t.size} / {t.size}</p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Present Today</p>
        {t.members.map((m) => (
          <p key={m.htpId} className={`text-xs ${m.present ? 'text-green-400' : 'text-muted'}`}>
            {m.present ? '[✓]' : '[ ]'} {m.fullName || m.htpId}{m.isLeader ? ' (Leader)' : ''}
          </p>
        ))}
      </div>

      <div className="border border-border-accent p-2">
        <p className="text-xs text-green-400">{t.presentCount} Present &nbsp; 0 Absent</p>
      </div>

      <div className="flex flex-col gap-2">
        {!confirmed && (
          <button onClick={onConfirm} className="btn-primary text-xs py-4 w-full">✓ Confirm Attendance</button>
        )}
        <button onClick={onWristbands} className="btn-secondary text-xs py-3 w-full">Issue Wristbands</button>
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// ── Screen 4: Partial Team ────────────────────────────────────────────────────
export function PartialTeamScreen({ d, onProceed, onReplacement, onEscalate, onNext }) {
  const t = d.team;
  const absent = t.members.filter(m => !m.present);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">PARTIAL TEAM DETECTED</p>
          <p className="text-xs text-muted">Some members not present</p>
        </div>
      </div>

      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
        <p className="font-pixel text-xs text-yellow-400">TEAM: {t.name}</p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Present Today</p>
        {t.members.map((m) => (
          <p key={m.htpId} className={`text-xs ${m.present ? 'text-green-400' : 'text-red-400'}`}>
            {m.present ? '[✓]' : '[ ]'} {m.fullName || m.htpId}{!m.present ? ' — Absent' : ''}
          </p>
        ))}
      </div>

      <div className="border border-border-accent p-2">
        <p className="text-xs text-yellow-400">{t.presentCount} / {t.size} Present</p>
      </div>

      <div className="flex flex-col gap-2">
        <button onClick={onProceed} className="btn-primary text-xs py-4 w-full">
          Proceed With {t.presentCount} Members
        </button>
        <button onClick={onReplacement} className="btn-secondary text-xs py-3 w-full">Request Replacement</button>
        <button onClick={onEscalate} className="btn-secondary text-xs py-3 w-full">Escalate To Admin</button>
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// ── Screen 5–7: Replacement Workflow ─────────────────────────────────────────
export function ReplacementScreen({ absentMember, onWalkIn, onPool, onSkip, onBack }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">ABSENT MEMBER DETECTED</p>
        </div>
      </div>

      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
        <p className="text-xs text-text">Missing: <span className="text-yellow-400">{absentMember.fullName || absentMember.htpId}</span></p>
        <p className="text-xs text-muted">{absentMember.htpId}</p>
      </div>

      <p className="text-xs text-purple-2 uppercase tracking-widest">Replacement Options</p>
      <div className="flex flex-col gap-2">
        <button onClick={onWalkIn} className="btn-primary text-xs py-4 w-full">Add Walk-In Replacement</button>
        <button onClick={onPool} className="btn-secondary text-xs py-3 w-full">Select From Replacement Pool</button>
        <button onClick={onSkip} className="btn-secondary text-xs py-3 w-full">Continue Without Replacement</button>
        <button onClick={onBack} className="text-xs text-muted py-2 w-full">← Back</button>
      </div>
    </div>
  );
}

export function WalkInForm({ onSubmit, onCancel, loading }) {
  const [form, setForm] = React.useState({ name: '', email: '', phone: '', college: '' });
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  return (
    <div className="flex flex-col gap-4">
      <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Add Replacement Participant</p>
      <input className="input text-xs py-3" placeholder="Name" value={form.name} onChange={set('name')} maxLength={100} />
      <input className="input text-xs py-3" placeholder="Email" value={form.email} onChange={set('email')} maxLength={100} type="email" />
      <input className="input text-xs py-3" placeholder="Phone (10 digits)" value={form.phone} onChange={(e) => setForm(f => ({ ...f, phone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) }))} maxLength={10} inputMode="numeric" />
      <input className="input text-xs py-3" placeholder="College" value={form.college} onChange={set('college')} maxLength={150} />
      <div className="flex gap-2">
        <button onClick={() => onSubmit(form)} disabled={loading || !form.name || !form.email}
          className="btn-primary text-xs py-3 flex-1">
          {loading ? 'Generating...' : 'Generate Temporary HTP-ID'}
        </button>
        <button onClick={onCancel} className="btn-secondary text-xs py-3 flex-1">Cancel</button>
      </div>
    </div>
  );
}

// ── Screen 8: Access Denied / Revoked ─────────────────────────────────────────
export function DeniedScreen({ reason, onNext }) {
  const isLocked = reason?.toLowerCase().includes('locked');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl">{isLocked ? '' : ''}</span>
        <div>
          <p className={`font-pixel text-sm ${isLocked ? 'text-purple-2' : 'text-red-400'}`}>
            {isLocked ? 'ATTENDANCE LOCKED' : 'ACCESS DENIED'}
          </p>
          <p className="text-xs text-muted">{reason}</p>
        </div>
      </div>
      <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
    </div>
  );
}

// ── Screen 10: Team Leader Absent ─────────────────────────────────────────────
export function TeamLeaderAbsentScreen({ d, onProceed, onAssignContact, onEscalate, onNext }) {
  const t = d.team;
  const present = t.members.filter(m => m.present && !m.isLeader);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">TEAM LEADER ABSENT</p>
        </div>
      </div>

      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
        <p className="text-xs text-text">Leader: <span className="text-yellow-400">{t.leaderName || t.leaderHtpId}</span></p>
        <p className="text-xs text-muted">{t.leaderHtpId}</p>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Remaining Members Present</p>
        {present.map((m) => (
          <p key={m.htpId} className="text-xs text-green-400">✓ {m.fullName || m.htpId}</p>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <button onClick={onProceed} className="btn-primary text-xs py-4 w-full">Proceed With Existing Team</button>
        <button onClick={onAssignContact} className="btn-secondary text-xs py-3 w-full">Assign Temporary Team Contact</button>
        <button onClick={onEscalate} className="btn-secondary text-xs py-3 w-full">Escalate To Admin</button>
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// ── Screen 12: Offline Mode ───────────────────────────────────────────────────
export function OfflineScreen({ htpId, onCheckin, onQueue, onNext }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">OFFLINE MODE</p>
          <p className="text-xs text-muted">Local Verification Active</p>
        </div>
      </div>
      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
        <p className="text-xs text-muted">Participant: <span className="text-text">{htpId}</span></p>
        <p className="text-xs text-green-400">Cached Validation: ✓ Valid Registration</p>
      </div>
      <div className="flex flex-col gap-2">
        <button onClick={onCheckin} className="btn-primary text-xs py-4 w-full">Temporary Check-In</button>
        <button onClick={onQueue} className="btn-secondary text-xs py-3 w-full">Queue For Sync</button>
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// ── Screen 13: Duplicate Simultaneous Scan ────────────────────────────────────
export function DuplicateScanScreen({ d, onLock, onEscalate, onIgnore }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-3xl"></span>
        <div>
          <p className="font-pixel text-yellow-400 text-sm">DUPLICATE ACTIVE SCAN</p>
          <p className="text-xs text-muted">Same QR scanned at multiple desks</p>
        </div>
      </div>
      <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
        <p className="text-xs text-muted">Participant: <span className="text-text">{d.htpId}</span></p>
        <p className="text-xs text-muted">Current Scan: <span className="text-yellow-400">{d.currentDesk}</span></p>
        <p className="text-xs text-muted">Other Active Scan: <span className="text-red-400">{d.otherDesk}</span></p>
      </div>
      <div className="flex flex-col gap-2">
        <button onClick={onLock} className="btn-danger text-xs py-4 w-full">Lock Participant</button>
        <button onClick={onEscalate} className="btn-secondary text-xs py-3 w-full">Escalate</button>
        <button onClick={onIgnore} className="btn-secondary text-xs py-3 w-full">Ignore</button>
      </div>
    </div>
  );
}

// ── Screen 14: Certificate Eligibility ───────────────────────────────────────
export function CertEligibilityScreen({ d, onGenerate, onRevoke, onNext }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Certificate Eligibility</p>
      <div className="border border-border-accent p-3 flex flex-col gap-1">
        <p className="text-xs text-text">{d.fullName || d.htpId}</p>
        <p className="text-xs text-green-400">✓ Attendance: Present</p>
        <p className="text-xs text-green-400">✓ Participation: Verified</p>
        <p className="text-xs text-muted">Replacement Status: None</p>
        <p className="text-xs text-green-400 mt-1">Certificate Status: ✓ Eligible</p>
      </div>
      <div className="flex flex-col gap-2">
        <button onClick={onGenerate} className="btn-primary text-xs py-4 w-full">Generate Certificate</button>
        <button onClick={onRevoke} className="btn-secondary text-xs py-3 w-full">Revoke Eligibility</button>
        <button onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
      </div>
    </div>
  );
}

// Need React for WalkInForm
import React from 'react';
