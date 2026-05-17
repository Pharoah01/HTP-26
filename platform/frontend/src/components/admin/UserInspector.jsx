import { useEffect, useState } from 'react';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import CyberSelect from '../ui/CyberSelect.jsx';

const TABS = ['Overview', 'Registrations', 'Attendance', 'Teams', 'QR', 'Audit'];

export default function UserInspector({ userId, onClose, onAction }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('Overview');
  const [actionLoading, setActionLoading] = useState(false);
  const { success, error: toastError } = useToast();
  const { user: currentUser } = useAuthStore();
  const currentUserRole = currentUser?.role;

  useEffect(() => {
    if (!userId) {
      setUser(null);
      setActiveTab('Overview');
      return;
    }
    fetchUser();
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [userId, onClose]);

  async function fetchUser() {
    setLoading(true);
    try {
      const res = await adminApi.user(userId);
      const data = res.data.data;
      // Backend returns { user, auditLogs } — merge auditLogs into user object for tab access
      setUser({ ...data.user, auditLogs: data.auditLogs || [] });
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to load user');
      onClose();
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange(role) {
    setActionLoading(true);
    try {
      await adminApi.assignRole(userId, role);
      success(`Role updated to ${role}`);
      await fetchUser();
      onAction();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to update role');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeactivate() {
    setActionLoading(true);
    try {
      await adminApi.deactivate(userId);
      success('User deactivated');
      await fetchUser();
      onAction();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to deactivate');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReactivate() {
    setActionLoading(true);
    try {
      await adminApi.reactivate(userId);
      success('User reactivated');
      await fetchUser();
      onAction();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to reactivate');
    } finally {
      setActionLoading(false);
    }
  }

  async function copyHtpId() {
    if (!user?.htpId) return;
    try {
      await navigator.clipboard.writeText(user.htpId);
      success('HTP-ID copied');
    } catch {
      toastError('Failed to copy');
    }
  }

  const isOpen = !!userId;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md md:max-w-md transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
        style={{ borderLeft: '2px solid var(--purple-2, #9b7dff)' }}
      >
        <div className="h-full overflow-y-auto bg-[#0a0714] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-[#2e2350]">
            <h2 className="font-pixel text-sm text-purple-2">{user?.htpId || 'User Inspector'}</h2>
            <button onClick={onClose} className="btn-secondary text-xs px-2 py-1">
              Close
            </button>
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex-1 p-4 flex flex-col gap-3">
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-8 w-3/4" />
              <div className="skeleton h-8 w-1/2" />
              <div className="skeleton h-32 w-full" />
            </div>
          ) : user ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Tabs */}
              <div className="flex overflow-x-auto border-b border-[#2e2350] px-4 gap-1 shrink-0">
                {TABS.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`text-xs px-3 py-2 whitespace-nowrap transition-colors ${activeTab === tab ? 'text-purple-2 border-b-2 border-purple-2 font-pixel' : 'text-muted hover:text-purple-2'}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              <div className="flex-1 overflow-y-auto p-4">
                {activeTab === 'Overview' && <OverviewTab user={user} currentUserRole={currentUserRole} onRoleChange={handleRoleChange} onDeactivate={handleDeactivate} onReactivate={handleReactivate} onCopyId={copyHtpId} actionLoading={actionLoading} />}
                {activeTab === 'Registrations' && <RegistrationsTab user={user} />}
                {activeTab === 'Attendance' && <AttendanceTab user={user} />}
                {activeTab === 'Teams' && <TeamsTab user={user} />}
                {activeTab === 'QR' && <QRTab user={user} />}
                {activeTab === 'Audit' && <AuditTab user={user} />}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

/* ─── Overview Tab ─── */
function OverviewTab({ user, currentUserRole, onRoleChange, onDeactivate, onReactivate, onCopyId, actionLoading }) {
  const profile = user.profile;
  const initials = (profile?.fullName || user.email || '?').charAt(0).toUpperCase();
  const isSuperAdmin = currentUserRole === 'SUPER_ADMIN';

  // Admin sees: PARTICIPANT, OWASPHTP26, ADMIN (no SUPER_ADMIN)
  // Super Admin sees all roles
  const roleOptions = isSuperAdmin
    ? [{ value: 'PARTICIPANT', label: 'PARTICIPANT' }, { value: 'OWASPHTP26', label: 'OWASPHTP26' }, { value: 'ADMIN', label: 'ADMIN' }, { value: 'SUPER_ADMIN', label: 'SUPER_ADMIN' }]
    : [{ value: 'PARTICIPANT', label: 'PARTICIPANT' }, { value: 'OWASPHTP26', label: 'OWASPHTP26' }, { value: 'ADMIN', label: 'ADMIN' }];

  // Hide SUPER_ADMIN badge from non-super-admins
  const displayRole = (!isSuperAdmin && user.role === 'SUPER_ADMIN') ? 'ADMIN' : user.role;

  return (
    <div className="flex flex-col gap-4">
      {/* Avatar + Identity */}
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-[#2e2350] flex items-center justify-center text-purple-2 font-pixel text-lg shrink-0">
          {initials}
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <p className="font-pixel text-sm truncate">{profile?.fullName || user.email}</p>
          <button onClick={onCopyId} className="text-xs text-muted hover:text-purple-2 text-left truncate transition-colors" title="Click to copy">
            {user.htpId}
          </button>
          <p className="text-xs text-muted truncate">{user.email}</p>
        </div>
      </div>

      {/* Badges */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`badge text-xs ${displayRole === 'SUPER_ADMIN' ? 'badge-red' : displayRole === 'ADMIN' ? 'badge-purple' : displayRole === 'OWASPHTP26' ? 'badge-yellow' : 'badge-green'}`}>
          {displayRole}
        </span>
        <span className={`badge text-xs ${user.isActive ? 'badge-green' : 'badge-red'}`}>
          {user.isActive ? 'Active' : 'Inactive'}
        </span>
      </div>

      {/* Profile Details */}
      <div className="card flex flex-col gap-2">
        <p className="kicker text-xs">Profile Details</p>
        <DetailRow label="Phone" value={profile?.phone} />
        <DetailRow label="City" value={profile?.city} />
        <DetailRow label="Type" value={profile?.userType} />
        {profile?.userType === 'STUDENT' ? (
          <>
            <DetailRow label="College" value={profile?.collegeName} />
            <DetailRow label="Department" value={profile?.department} />
            <DetailRow label="Year" value={profile?.yearOfStudy} />
          </>
        ) : (
          <>
            <DetailRow label="Organization" value={profile?.organization} />
            <DetailRow label="Designation" value={profile?.designation} />
          </>
        )}
      </div>

      {/* Timestamps */}
      <div className="card flex flex-col gap-2">
        <p className="kicker text-xs">Timestamps</p>
        <DetailRow label="Created" value={user.createdAt ? new Date(user.createdAt).toLocaleString() : null} />
        <DetailRow label="Last Login" value={user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : null} />
      </div>

      {/* Actions — role-dependent */}
      <div className="card flex flex-col gap-3">
        <p className="kicker text-xs">Actions</p>

        {/* Role change — available to both ADMIN and SUPER_ADMIN */}
        <div className="flex flex-col gap-2">
          <label className="text-xs text-muted">Role</label>
          <CyberSelect
            value={user.role}
            onChange={onRoleChange}
            options={roleOptions}
            disabled={actionLoading || (!isSuperAdmin && user.role === 'SUPER_ADMIN')}
          />
        </div>

        {/* SUPER_ADMIN only: Deactivate / Reactivate / Ban / Delete */}
        {isSuperAdmin && (
          <div className="flex flex-col gap-2 border-t border-red-800/30 pt-3 mt-1">
            <p className="text-xs text-red-400 font-pixel uppercase tracking-widest">Super Admin Controls</p>
            {user.isActive ? (
              <button onClick={onDeactivate} disabled={actionLoading} className="btn-danger text-xs px-3 py-2.5 w-full">
                Deactivate User
              </button>
            ) : (
              <button onClick={onReactivate} disabled={actionLoading} className="btn-primary text-xs px-3 py-2.5 w-full">
                Reactivate User
              </button>
            )}
          </div>
        )}

        {/* ADMIN only: Report button (not deactivate/ban) */}
        {!isSuperAdmin && (
          <div className="flex flex-col gap-2 border-t border-border-accent pt-3 mt-1">
            <button className="btn-secondary text-xs px-3 py-2.5 w-full" disabled>
              Report User (coming soon)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Registrations Tab ─── */
function RegistrationsTab({ user }) {
  const registrations = user.registrations || [];
  if (!registrations.length) return <EmptyState text="No registrations found" />;

  return (
    <div className="flex flex-col gap-2">
      {registrations.map((reg) => (
        <div key={reg.id} className="card flex flex-col gap-1">
          <p className="font-pixel text-xs">{reg.event?.name || 'Unknown Event'}</p>
          <div className="flex items-center gap-2 flex-wrap">
            {reg.event?.day && <span className="text-xs text-muted">{reg.event.day}</span>}
            <span className={`badge text-xs ${reg.status === 'CONFIRMED' ? 'badge-green' : reg.status === 'CANCELLED' ? 'badge-red' : 'badge-yellow'}`}>
              {reg.status}
            </span>
            {reg.team?.name && <span className="text-xs text-purple-2">Team: {reg.team.name}</span>}
          </div>
          <p className="text-xs text-muted">Registered: {new Date(reg.registeredAt).toLocaleDateString()}</p>
          {reg.attendance && (
            <div className="flex items-center gap-2 flex-wrap mt-1">
              <span className={`badge text-xs ${reg.attendance.status === 'PRESENT' ? 'badge-green' : 'badge-red'}`}>
                {reg.attendance.status}
              </span>
              {reg.attendance.wristbandIssued && <span className="badge-green badge text-xs">Wristband</span>}
              {reg.attendance.badgeIssued && <span className="badge-purple badge text-xs">Stickers</span>}
              {reg.attendance.markedAt && <span className="text-xs text-muted">{new Date(reg.attendance.markedAt).toLocaleTimeString()}</span>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ─── Attendance Tab ─── */
function AttendanceTab({ user }) {
  const records = user.attendances || [];
  if (!records.length) return <EmptyState text="No attendance records" />;

  return (
    <div className="flex flex-col gap-2">
      {records.map((att) => (
        <div key={att.id} className="card flex flex-col gap-1">
          <p className="font-pixel text-xs">{att.event?.name || 'Unknown Event'}</p>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge text-xs ${att.status === 'PRESENT' ? 'badge-green' : att.status === 'ABSENT' ? 'badge-red' : 'badge-yellow'}`}>
              {att.status}
            </span>
            {att.markedAt && <span className="text-xs text-muted">{new Date(att.markedAt).toLocaleString()}</span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap text-xs text-muted">
            {att.wristbandIssued && <span className="badge-green badge text-xs">Wristband</span>}
            {att.badgeIssued && <span className="badge-purple badge text-xs">Stickers</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── Teams Tab ─── */
function TeamsTab({ user }) {
  const memberships = user.teamMemberships || [];
  if (!memberships.length) return <EmptyState text="No team memberships" />;

  return (
    <div className="flex flex-col gap-2">
      {memberships.map((tm) => (
        <div key={tm.id} className="card flex flex-col gap-2">
          <p className="font-pixel text-xs">{tm.team?.name || 'Unnamed Team'}</p>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted">{tm.team?.event?.name} · {tm.team?.event?.day}</span>
            <span className={`badge text-xs ${tm.team?.leaderId === user.id ? 'badge-purple' : 'badge-green'}`}>
              {tm.team?.leaderId === user.id ? 'Leader' : 'Member'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 mt-1">
            <p className="text-xs text-muted">Leader: {tm.team?.leader?.profile?.fullName || tm.team?.leader?.htpId}</p>
            <div className="flex flex-wrap gap-1">
              {tm.team?.members?.map((m, i) => (
                <span key={i} className="text-xs text-muted bg-[#1a1230] px-2 py-0.5 rounded">
                  {m.user?.profile?.fullName || m.user?.htpId}
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── QR Tab ─── */
function QRTab({ user }) {
  const tokens = user.qrTokens || [];
  if (!tokens.length) return <EmptyState text="No QR tokens" />;

  return (
    <div className="flex flex-col gap-2">
      {tokens.map((qr) => (
        <div key={qr.id} className="card flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge text-xs ${qr.status === 'ACTIVE' ? 'badge-green' : qr.status === 'REVOKED' ? 'badge-red' : qr.status === 'USED' ? 'badge-purple' : 'badge-yellow'}`}>
              {qr.status}
            </span>
          </div>
          <div className="text-xs text-muted flex flex-col gap-0.5">
            <span>Issued: {new Date(qr.issuedAt).toLocaleDateString()}</span>
            <span>Expires: {new Date(qr.expiresAt).toLocaleDateString()}</span>
            {qr.lastScannedAt && <span>Last scanned: {new Date(qr.lastScannedAt).toLocaleString()}</span>}
            {qr.scanCount != null && <span>Scan count: {qr.scanCount}</span>}
            {qr.revokeReason && <span className="text-red-400">Revoked: {qr.revokeReason}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── Audit Tab ─── */
function AuditTab({ user }) {
  const logs = user.auditLogs || [];
  if (!logs.length) return <EmptyState text="No audit log entries" />;

  return (
    <div className="flex flex-col gap-2">
      {logs.slice(0, 20).map((log) => (
        <div key={log.id} className="card flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted">{new Date(log.createdAt).toLocaleString()}</span>
            <span className="font-pixel text-xs text-purple-2">{log.action}</span>
          </div>
          <span className="text-xs text-muted">{log.resource}{log.resourceId ? ` · ${log.resourceId.slice(0, 8)}` : ''}</span>
          {log.metadata && (
            <span className="text-xs text-muted truncate">{JSON.stringify(log.metadata).slice(0, 80)}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/* ─── Helpers ─── */
function DetailRow({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-xs text-right">{value}</span>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="flex items-center justify-center h-32">
      <p className="text-xs text-muted">{text}</p>
    </div>
  );
}
