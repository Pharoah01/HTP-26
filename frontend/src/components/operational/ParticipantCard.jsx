import { useState } from 'react';
import { sanitizeDisplay } from '../../utils/sanitize.js';
import StatusBadge from '../ui/StatusBadge.jsx';

export default function ParticipantCard({ participant, onMarkPresent, onWristband, onBadge, actionId }) {
  const [copied, setCopied] = useState(false);

  function copyId() {
    navigator.clipboard.writeText(participant.htpId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="card flex flex-col gap-3 p-3 sm:p-4">
      <div className="min-w-0">
        <p className="font-pixel text-xs truncate">{sanitizeDisplay(participant.profile?.fullName || participant.email)}</p>
        <p className="text-muted text-xs cursor-pointer hover:text-purple-2 transition-colors truncate" onClick={copyId}>
          {copied ? 'Copied!' : sanitizeDisplay(participant.htpId)}
        </p>
        {participant.profile?.collegeName && (
          <p className="text-xs text-purple-2 truncate">{sanitizeDisplay(participant.profile.collegeName)}</p>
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
                  : <button type="button" onClick={() => onWristband(reg.attendance.id)} disabled={actionId === reg.attendance.id}
                      className="btn-secondary text-xs px-3 py-2.5 flex-1">
                      {actionId === reg.attendance.id ? '...' : 'Issue Wristband'}
                    </button>
                }
                {reg.attendance.badgeIssued
                  ? <span className="badge-green text-xs">Stickers ✓</span>
                  : <button type="button" onClick={() => onBadge(reg.attendance.id)} disabled={actionId === reg.attendance.id}
                      className="btn-secondary text-xs px-3 py-2.5 flex-1">
                      {actionId === reg.attendance.id ? '...' : 'Issue Stickers'}
                    </button>
                }
              </div>
            </div>
          ) : reg.status === 'CONFIRMED' && (
            <button type="button" onClick={() => onMarkPresent(reg.id)} disabled={actionId === reg.id}
              className="btn-primary text-sm py-4 w-full">
              {actionId === reg.id ? '...' : '✓ Mark Present'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
