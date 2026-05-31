import { useEffect, useState } from 'react';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';

const STATUS_BADGE = {
  PENDING: 'badge-yellow',
  CONFIRMED: 'badge-green',
  REJECTED: 'badge-red',
  WAITLISTED: 'badge',
  CANCELLED: 'badge-red',
  RSVP_PENDING: 'badge-yellow',
  RSVP_CONFIRMED: 'badge-green',
  RSVP_DECLINED: 'badge-red',
  FINAL_PENDING: 'badge-yellow',
  FINAL_CONFIRMED: 'badge-green',
  FINAL_DECLINED: 'badge-red',
  CHECKED_IN: 'badge-green',
  ATTENDED: 'badge-green',
  NO_SHOW: 'badge-red',
};

export default function EventRegistrations({ eventId, eventName }) {
  const { user } = useAuthStore();
  const [regs, setRegs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState('CONFIRMED');
  const [actionId, setActionId] = useState(null);
  const { success, error: toastError } = useToast();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  async function loadRegs() {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/registrations/admin?eventId=${eventId}&status=${filter}&limit=50`, {
        headers: { Authorization: `Bearer ${useAuthStore.getState().accessToken}` },
      });
      const data = await res.json();
      setRegs(data.data?.registrations || []);
    } catch {
      setRegs([]);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (expanded && isSuperAdmin) loadRegs();
  }, [expanded, filter]);

  // Only SUPER_ADMIN can see this
  if (!isSuperAdmin) return null;

  async function handleAction(regId, status) {
    setActionId(regId);
    try {
      await fetch(`/api/v1/registrations/admin/${regId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${useAuthStore.getState().accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      success(`Registration ${status.toLowerCase()}`);
      await loadRegs();
    } catch (e) {
      toastError('Failed to update registration');
    }
    setActionId(null);
  }

  return (
    <div className="border-t border-border-accent pt-3 mt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs text-purple-2 font-pixel uppercase tracking-widest hover:text-purple transition-colors"
      >
        {expanded ? '▾ Registrations' : '▸ Registrations'}
      </button>

      {expanded && (
        <div className="mt-3 flex flex-col gap-3">
          {/* Filter tabs */}
          <div className="flex gap-1 flex-wrap">
            {['CONFIRMED', 'WAITLISTED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'RSVP_DECLINED', 'FINAL_CONFIRMED', 'FINAL_DECLINED', 'NO_SHOW', 'CANCELLED'].map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`text-xs px-2 py-1 border rounded-sm transition-colors ${filter === s ? 'border-purple-2 text-purple-2' : 'border-border-accent text-muted hover:text-text'}`}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Registration list */}
          {loading ? (
            <div className="skeleton h-16" />
          ) : regs.length === 0 ? (
            <p className="text-xs text-muted">No {filter.toLowerCase()} registrations for this event.</p>
          ) : (
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
              {regs.map((reg) => (
                <div key={reg.id} className="border border-border-accent rounded-sm p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <p className="text-xs font-pixel truncate">{reg.user?.profile?.fullName || reg.user?.htpId || 'Unknown'}</p>
                      <p className="text-xs text-muted truncate">{reg.user?.htpId} · {reg.user?.email}</p>
                    </div>
                    <span className={`badge text-xs ${STATUS_BADGE[reg.status] || 'badge'}`}>{reg.status}</span>
                  </div>
                  {reg.team?.name && (
                    <div className="flex flex-col gap-1">
                      <p className="text-xs text-purple-2">Team: {reg.team.name}</p>
                      {reg.team.members?.length > 0 && (
                        <div className="flex flex-wrap gap-1 ml-2">
                          {reg.team.members.map((m, i) => (
                            <span key={i} className="text-xs text-muted bg-[#1a1230] px-2 py-0.5 rounded-sm">
                              {m.user?.profile?.fullName || m.user?.htpId}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-muted">{new Date(reg.registeredAt).toLocaleString()}</p>

                  {/* Quick actions */}
                  <div className="flex gap-2 flex-wrap">
                    {reg.status !== 'CONFIRMED' && (
                      <button
                        onClick={() => handleAction(reg.id, 'CONFIRMED')}
                        disabled={actionId === reg.id}
                        className="text-xs border border-green-700 text-green-400 px-3 py-1.5 rounded-sm hover:bg-green-900/20 transition-colors"
                      >
                        Confirm
                      </button>
                    )}
                    {reg.status !== 'WAITLISTED' && reg.status !== 'CANCELLED' && (
                      <button
                        onClick={() => handleAction(reg.id, 'WAITLISTED')}
                        disabled={actionId === reg.id}
                        className="text-xs border border-border-accent text-muted px-3 py-1.5 rounded-sm hover:text-text transition-colors"
                      >
                        Waitlist
                      </button>
                    )}
                    {reg.status !== 'FINAL_CONFIRMED' && (
                      <button
                        onClick={() => handleAction(reg.id, 'FINAL_CONFIRMED')}
                        disabled={actionId === reg.id}
                        className="text-xs border border-purple text-purple-2 px-3 py-1.5 rounded-sm hover:bg-purple/10 transition-colors"
                      >
                        Final Confirm
                      </button>
                    )}
                    {reg.status !== 'CANCELLED' && (
                      <button
                        onClick={() => handleAction(reg.id, 'CANCELLED')}
                        disabled={actionId === reg.id}
                        className="text-xs border border-red-700 text-red-400 px-3 py-1.5 rounded-sm hover:bg-red-900/20 transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
