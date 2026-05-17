import { Link } from 'react-router-dom';
import { sanitizeDisplay } from '../../utils/sanitize.js';
import { formatDate } from '../../utils/format.js';

// ── Category config ────────────────────────────────────────────────────────────
const DAY_META = {
  DAY1: { label: 'Expert Talk',  color: 'badge-cyan',   glow: 'rgba(56,189,248,0.35)' },
  DAY2: { label: 'Masterclass',  color: 'badge-purple', glow: 'rgba(111,53,255,0.35)' },
  DAY3: { label: 'CSS Battle',   color: 'badge-lime',   glow: 'rgba(163,230,53,0.3)'  },
  DAY4: { label: 'CTF',          color: 'badge-red',    glow: 'rgba(239,68,68,0.35)'  },
  DAY5: { label: 'Hackathon',    color: 'badge-amber',  glow: 'rgba(245,158,11,0.35)' },
};

// ── Capacity helpers ───────────────────────────────────────────────────────────
function getCapacityState(confirmed, capacity) {
  if (capacity == null || capacity === 0) return null;
  const remaining = Math.max(0, capacity - confirmed);
  const pct       = Math.min(100, Math.round((confirmed / capacity) * 100));
  const isFull    = confirmed >= capacity;
  const isLimited = !isFull && remaining <= Math.ceil(capacity * 0.1); // ≤10%

  return { confirmed, capacity, remaining, pct, isFull, isLimited };
}

function CapacityBlock({ confirmed, capacity, isOpen }) {
  const s = getCapacityState(confirmed, capacity);
  if (!s) return null;

  const barColor  = s.isFull ? 'bg-red-500'    : s.isLimited ? 'bg-yellow-400' : 'bg-green-500';
  const textColor = s.isFull ? 'text-red-400'  : s.isLimited ? 'text-yellow-400' : 'text-green-400';
  const statusLabel = s.isFull
    ? '✗ Full'
    : s.isLimited
    ? 'Few Slots Left'
    : isOpen
    ? '✓ Open'
    : '— Closed';

  return (
    <div className="flex flex-col gap-1.5">
      {/* Count + status row */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">
          ({s.confirmed} / {s.capacity})
        </span>
        <span className={`font-pixel text-xs ${textColor}`}>{statusLabel}</span>
      </div>
      {/* Bar */}
      <div className="cap-bar-bg">
        <div className={`cap-bar-fill ${barColor}`} style={{ width: `${s.pct}%` }} />
      </div>
      {/* Remaining label */}
      {!s.isFull && (
        <p className={`text-xs ${textColor}`}>
          {s.remaining === 0 ? 'No slots remaining' : `${s.remaining} slot${s.remaining !== 1 ? 's' : ''} remaining`}
        </p>
      )}
      {s.isFull && (
        <p className="text-xs text-red-400 font-pixel">REGISTRATION CLOSED</p>
      )}
    </div>
  );
}

// ── Registration status pill ───────────────────────────────────────────────────
function RegStatusPill({ confirmed, capacity, isOpen }) {
  const s = getCapacityState(confirmed, capacity);
  if (!isOpen && !s?.isFull) {
    return <span className="reg-pill reg-pill-closed">— Closed</span>;
  }
  if (!s) return null;
  if (s.isFull)    return <span className="reg-pill reg-pill-full">✗ Full</span>;
  if (s.isLimited) return <span className="reg-pill reg-pill-limited">Few Slots Left</span>;
  return <span className="reg-pill reg-pill-open">✓ Registrations Open</span>;
}

// ── Main card ─────────────────────────────────────────────────────────────────
export default function EventCard({ event }) {
  const meta     = DAY_META[event.day] || { label: event.day, color: 'badge-purple', glow: 'rgba(111,53,255,0.35)' };
  const confirmed = event.confirmedCount ?? 0;

  return (
    <Link
      to={`/events/${event.id}`}
      className="event-poster-card group"
      draggable="false"
      style={{ '--card-glow': meta.glow }}
    >
      {/* ── Poster area ── */}
      <div className="poster-wrap poster-scanline">
        {event.posterUrl ? (
          <img
            src={event.posterUrl}
            alt={sanitizeDisplay(event.name)}
            className="poster-img"
            draggable="false"
            loading="lazy"
          />
        ) : (
          <div className="poster-placeholder">
            <span className="frame-corner frame-tl" aria-hidden="true" />
            <span className="frame-corner frame-tr" aria-hidden="true" />
            <span className="frame-corner frame-bl" aria-hidden="true" />
            <span className="frame-corner frame-br" aria-hidden="true" />
            <div className="flex flex-col items-center gap-3 px-4 text-center">
              <p className="font-pixel text-purple text-xs uppercase tracking-widest">{meta.label}</p>
              <p className="font-pixel text-xs text-muted leading-relaxed">{sanitizeDisplay(event.name)}</p>
            </div>
          </div>
        )}

        {/* Category badge — top-left overlay */}
        <div className="absolute top-3 left-3 z-10">
          <span className={`${meta.color} text-xs`}>{meta.label}</span>
        </div>

        {/* Closed overlay */}
        {!event.isOpen && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center z-10">
            <span className="font-pixel text-xs text-red-400 border border-red-700 px-3 py-1 bg-black/60">
              CLOSED
            </span>
          </div>
        )}

        {/* Hover gradient reveal */}
        <div className="poster-hover-overlay" aria-hidden="true" />
      </div>

      {/* ── Info panel ── */}
      <div className="flex flex-col gap-2.5 p-4">
        {/* Title + format */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm leading-snug flex-1">{sanitizeDisplay(event.name)}</h3>
          <span className="badge text-xs shrink-0">{event.format}</span>
        </div>

        {/* Date + venue */}
        <div className="flex flex-col gap-0.5">
          <p className="text-muted text-xs">{formatDate(event.date)}</p>
          <p className="text-muted text-xs truncate">{sanitizeDisplay(event.venue)}</p>
        </div>

        {/* Capacity */}
        <CapacityBlock
          confirmed={confirmed}
          capacity={event.capacity}
          isOpen={event.isOpen}
        />

        {/* Footer row */}
        <div className="flex items-center justify-between mt-0.5 pt-2 border-t border-border">
          <RegStatusPill confirmed={confirmed} capacity={event.capacity} isOpen={event.isOpen} />
          <span className="text-xs text-purple-2 group-hover:text-purple transition-colors font-pixel">
            Details →
          </span>
        </div>
      </div>
    </Link>
  );
}
