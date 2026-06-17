import { sanitizeDisplay } from '../../utils/sanitize.js';
import { formatTime } from '../../utils/format.js';

export default function ScanResult({ result, onWristband, onBadge, onNext, actionLoading }) {
  if (!result) return null;

  const { type, data, reason, wristbanded, badged } = result;

  const borderCls = type === 'VERIFIED' ? 'border-green-700'
    : type === 'ALREADY_CHECKED_IN' ? 'border-yellow-700'
    : 'border-red-700';

  return (
    <div className={`card p-5 flex flex-col gap-4 ${borderCls}`}>
      {type === 'VERIFIED' && (
        <>
          <div className="flex items-center gap-3">
            <span className="text-2xl"></span>
            <p className="font-pixel text-green-400 text-sm">VERIFIED</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-pixel text-xs">{sanitizeDisplay(data.fullName)}</p>
            <p className="text-xs text-purple-2">{sanitizeDisplay(data.htpId)}</p>
            {data.collegeName && <p className="text-xs text-muted">{sanitizeDisplay(data.collegeName)}</p>}
          </div>
          {data.registrations?.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Registered Events</p>
              {data.registrations.map((r) => (
                <p key={r.eventName} className="text-xs text-muted">{r.attended ? '✓' : '○'} {r.eventName}</p>
              ))}
            </div>
          )}
          {data.team && (
            <div className="border border-border-accent p-3 flex flex-col gap-1">
              <p className="text-xs text-purple-2">Team: {sanitizeDisplay(data.team.name)} · {data.team.presentCount}/{data.team.size} present</p>
              {data.team.members.map((m) => (
                <p key={m.htpId} className="text-xs text-muted">{m.present ? '✓' : '○'} {sanitizeDisplay(m.fullName || m.htpId)}</p>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2">
            {!wristbanded
              ? <button type="button" onClick={onWristband} disabled={actionLoading === 'wristband'} className="btn-primary text-xs py-4 w-full">
                  {actionLoading === 'wristband' ? '...' : '✓ Issue Wristband'}
                </button>
              : <span className="badge-green text-xs w-fit">Wristband ✓</span>
            }
            {!badged
              ? <button type="button" onClick={onBadge} disabled={actionLoading === 'badge'} className="btn-secondary text-xs py-3 w-full">
                  {actionLoading === 'badge' ? '...' : '✓ Issue Stickers'}
                </button>
              : <span className="badge-green text-xs w-fit">Stickers ✓</span>
            }
          </div>
        </>
      )}

      {type === 'ALREADY_CHECKED_IN' && (
        <>
          <div className="flex items-center gap-3">
            <span className="text-2xl"></span>
            <p className="font-pixel text-yellow-400 text-sm">ALREADY CHECKED IN</p>
          </div>
          <div className="border border-yellow-700 bg-[rgba(60,50,0,0.25)] p-3 flex flex-col gap-1">
            <p className="font-pixel text-xs">{sanitizeDisplay(data.fullName)}</p>
            <p className="text-xs text-purple-2">{sanitizeDisplay(data.htpId)}</p>
            <p className="text-xs text-muted">At: <span className="text-yellow-400">{formatTime(data.checkedInAt)}</span></p>
          </div>
          <div className="flex flex-col gap-1">
            <p className={`text-xs ${data.wristbandIssued ? 'text-green-400' : 'text-muted'}`}>
              {data.wristbandIssued ? '✓ Wristband Issued' : '○ Wristband Not Issued'}
            </p>
            <p className={`text-xs ${data.badgeIssued ? 'text-green-400' : 'text-muted'}`}>
              {data.badgeIssued ? '✓ Stickers Issued' : '○ Stickers Not Issued'}
            </p>
          </div>
        </>
      )}

      {type === 'DENIED' && (
        <div className="flex items-center gap-3">
          <span className="text-2xl">{reason?.includes('locked') || reason?.includes('LOCKED') ? '' : ''}</span>
          <div>
            <p className="font-pixel text-red-400 text-sm">ACCESS DENIED</p>
            <p className="text-xs text-muted">{sanitizeDisplay(reason)}</p>
          </div>
        </div>
      )}

      <button type="button" onClick={onNext} className="btn-secondary text-xs py-3 w-full">Scan Next →</button>
    </div>
  );
}
