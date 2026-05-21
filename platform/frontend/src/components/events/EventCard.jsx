import { Link } from 'react-router-dom';
import { sanitizeDisplay } from '../../utils/sanitize.js';
import { formatDate } from '../../utils/format.js';

// ── Category config ────────────────────────────────────────────────────────────
const DAY_META = {
  DAY1: { label: 'Expert Talk',  color: 'badge-cyan' },
  DAY2: { label: 'Masterclass',  color: 'badge-purple' },
  DAY3: { label: 'CSS Battle',   color: 'badge-lime' },
  DAY4: { label: 'CTF',          color: 'badge-red' },
  DAY5: { label: 'Hackathon',    color: 'badge-amber' },
};

export default function EventCard({ event }) {
  const meta = DAY_META[event.day] || { label: event.day, color: 'badge-purple' };
  const confirmed = event.confirmedCount ?? 0;
  const isFull = confirmed >= event.capacity;

  return (
    <Link
      to={`/events/${event.id}`}
      className="group relative block overflow-hidden border border-border-accent bg-bg aspect-[3/4] focus:outline-none focus-visible:ring-2 focus-visible:ring-purple"
      draggable="false"
    >
      {/* Poster image — fills entire card */}
      {event.posterUrl ? (
        <img
          src={event.posterUrl}
          alt={sanitizeDisplay(event.name)}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          draggable="false"
          loading="lazy"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface">
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />
          <p className="font-pixel text-purple text-xs uppercase tracking-widest">{meta.label}</p>
          <p className="font-pixel text-xs text-muted">{sanitizeDisplay(event.name)}</p>
        </div>
      )}

      {/* Category badge — always visible, top-left */}
      <div className="absolute top-3 left-3 z-10">
        <span className={`${meta.color} text-xs`}>{meta.label}</span>
      </div>

      {/* Status badge — always visible, top-right */}
      <div className="absolute top-3 right-3 z-10">
        <span className={`text-xs px-2 py-0.5 border ${isFull ? 'border-red-600 text-red-400 bg-black/70' : event.isOpen ? 'border-green-600 text-green-400 bg-black/70' : 'border-border-accent text-muted bg-black/70'}`}>
          {isFull ? 'Full' : event.isOpen ? 'Open' : 'Closed'}
        </span>
      </div>

      {/* Closed overlay */}
      {!event.isOpen && (
        <div className="absolute inset-0 bg-black/50 z-[5]" />
      )}

      {/* Hover overlay — slides up from bottom */}
      {/* Desktop: hidden by default, shown on hover */}
      {/* Mobile: always visible (no hover on touch) */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end p-4 pt-16 bg-gradient-to-t from-black/95 via-black/70 to-transparent opacity-100 md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0 md:group-focus-within:opacity-100 md:group-focus-within:translate-y-0 transition-all duration-300">
        {/* Event format tag */}
        <span className="text-xs text-purple-2 uppercase tracking-widest mb-1">{event.format}</span>

        {/* Event name */}
        <h3 className="font-pixel text-sm text-text leading-snug" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9), 0 0 8px rgba(0,0,0,0.6)' }}>{sanitizeDisplay(event.name)}</h3>

        {/* Date + venue */}
        <p className="text-xs text-muted mt-1">{formatDate(event.date)}</p>
        <p className="text-xs text-muted truncate">{sanitizeDisplay(event.venue)}</p>

        {/* Capacity */}
        <p className="text-xs text-purple-2 mt-2">({confirmed} / {event.capacity})</p>

        {/* Open details button */}
        <span className="inline-block mt-3 text-xs font-pixel text-text border border-border-accent px-3 py-1.5 w-fit group-hover:border-purple group-hover:text-purple-2 transition-colors">
          Open Details
        </span>
      </div>
    </Link>
  );
}
