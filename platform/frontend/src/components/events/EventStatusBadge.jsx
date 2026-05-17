// Shows open/closed + locked state for an event
export default function EventStatusBadge({ isOpen, isLocked }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`badge text-xs ${isOpen ? 'badge-green' : 'badge-red'}`}>
        {isOpen ? 'OPEN' : 'CLOSED'}
      </span>
      {isLocked && <span className="badge-yellow text-xs">LOCKED</span>}
    </span>
  );
}
