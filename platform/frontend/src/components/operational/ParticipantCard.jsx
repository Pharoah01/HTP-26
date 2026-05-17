import { sanitizeDisplay } from '../../utils/sanitize.js';
import StatusBadge from '../ui/StatusBadge.jsx';

export default function ParticipantCard({ participant, onMarkPresent, onWristband, onBadge, actionId }) {
  return (
    <div className="card flex flex-col gap-3">
      <div>
        <p className="font-pixel text-xs">{sanitizeDisplay(participant.profile?.fullName || participant.email)}</p>
        <p className="text-muted text-xs">{sanitizeDisplay(participant.htpId)}</p>
        {participant.profile?.collegeName && (
          <p className="text-xs text-purple-2">{sanitizeDisplay(participant.profile.collegeName)}</p>
        )}
      </div>

      {participant.registrations?.map((reg) => (
        <div key={reg.id} className="border border-border p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-bold">{sanitizeDisplay(reg.event?.name)}</p>
            <StatusBadge status={reg.status} />
          </div>

          {reg.attendance ? (
            <div className="flex flex-col gap-2">
              <StatusBadge status={reg.attendance.status} />
              <div className="flex gap-2 flex-wrap">
                {reg.attendance.wristbandIssued
                  ? <span className="badge-green text-xs">Wristband ✓</span>
                  : <button onClick={() => onWristband(reg.attendance.id)} disabled={actionId === reg.attendance.id}
                      className="btn-secondary text-xs px-3 py-2.5 flex-1">
                      {actionId === reg.attendance.id ? '...' : 'Issue Wristband'}
                    </button>
                }
                {reg.attendance.badgeIssued
                  ? <span className="badge-green text-xs">Stickers ✓</span>
                  : <button onClick={() => onBadge(reg.attendance.id)} disabled={actionId === reg.attendance.id}
                      className="btn-secondary text-xs px-3 py-2.5 flex-1">
                      {actionId === reg.attendance.id ? '...' : 'Issue Stickers'}
                    </button>
                }
              </div>
            </div>
          ) : reg.status === 'CONFIRMED' && (
            <button onClick={() => onMarkPresent(reg.id)} disabled={actionId === reg.id}
              className="btn-primary text-sm py-4 w-full">
              {actionId === reg.id ? '...' : '✓ Mark Present'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
