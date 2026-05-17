const MAP = {
  // Registration
  CONFIRMED: 'badge-green',
  PENDING: 'badge-yellow',
  CANCELLED: 'badge-red',
  REJECTED: 'badge-red',
  WAITLISTED: 'badge',
  // Attendance
  PRESENT: 'badge-green',
  ABSENT: 'badge-red',
  REPLACED: 'badge-yellow',
  EXCUSED: 'badge',
  // QR
  ACTIVE: 'badge-green',
  USED: 'badge-yellow',
  REVOKED: 'badge-red',
  EXPIRED: 'badge',
  // Incident
  OPEN: 'badge-red',
  INVESTIGATING: 'badge-yellow',
  RESOLVED: 'badge-green',
  CLOSED: 'badge',
  // Replacement
  REQUESTED: 'badge-yellow',
  APPROVED: 'badge-green',
  COMPLETED: 'badge-green',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`${MAP[status] || 'badge'} text-xs`}>{status}</span>
  );
}
