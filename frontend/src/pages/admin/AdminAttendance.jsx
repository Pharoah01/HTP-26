import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { eventsApi, attendanceApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import OverrideModal from '../../components/admin/OverrideModal.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { sanitizeDisplay } from '../../utils/sanitize.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import { downloadCsv } from '../../utils/exportCsv.js';

export default function AdminAttendance() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [attendance, setAttendance] = useState([]);
  const [attSearch, setAttSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // attendanceId | null
  const { user } = useAuthStore();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    eventsApi.list().then((r) => setEvents(r.data.data.events));
  }, []);

  async function loadAttendance(eid) {
    setEventId(eid); setLoading(true);
    const r = await attendanceApi.eventList(eid);
    setAttendance(r.data.data.attendances);
    setLoading(false);
  }

  async function handleOverride({ status, reason }) {
    setSaving(true);
    try {
      await attendanceApi.override(modal, { status, reason });
      setModal(null);
      await loadAttendance(eventId);
    } finally {
      setSaving(false);
    }
  }

  function handleExport() {
    const rows = attendance.map((a) => ({
      HTP_ID: a.user?.htpId || '',
      Name: a.user?.profile?.fullName || '',
      Phone: a.user?.profile?.phone || '',
      Event: events.find((e) => e.id === eventId)?.name || '',
      Status: a.status,
      MarkedAt: a.createdAt ? new Date(a.createdAt).toISOString() : '',
      WristbandIssued: a.wristbandIssued ? 'Yes' : 'No',
      BadgeIssued: a.badgeIssued ? 'Yes' : 'No',
    }));
    downloadCsv(rows, 'attendance_export');
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <h1 className="glow-title text-2xl">Attendance</h1>
      <div className="flex flex-wrap items-center gap-3">
        <CyberSelect
          value={eventId}
          onChange={(v) => loadAttendance(v)}
          options={[
            { value: '', label: 'Select event...' },
            ...events.map((ev) => ({ value: ev.id, label: ev.name })),
          ]}
          placeholder="Select event..."
          className="w-full sm:w-72"
        />
        <input
          className="input text-sm w-full sm:w-56"
          placeholder="Search name / HTP-ID..."
          value={attSearch}
          onChange={(e) => setAttSearch(e.target.value)}
        />
        {attendance.length > 0 && user?.role !== 'ADMIN' && (
          <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
        )}
      </div>

      {loading ? <div className="skeleton h-64" /> : attendance.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">{attendance.length} records</p>
          {attendance.filter(a => {
            if (!attSearch) return true;
            const q = attSearch.toLowerCase();
            return a.user?.profile?.fullName?.toLowerCase().includes(q) || a.user?.htpId?.toLowerCase().includes(q);
          }).map((a) => (
            <div key={a.id} className="card flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-pixel text-xs">{sanitizeDisplay(a.user?.profile?.fullName || a.user?.htpId)}</p>
                <p className="text-muted text-xs">{sanitizeDisplay(a.user?.htpId)}</p>
                {a.isOverride && <p className="text-xs text-yellow-400">Override: {sanitizeDisplay(a.overrideReason)}</p>}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={a.status} />
                {a.wristbandIssued && <span className="badge-green text-xs">Wristband</span>}
                {a.badgeIssued && <span className="badge-green text-xs">Stickers</span>}
                <button type="button" onClick={() => setModal(a.id)} className="btn-secondary text-xs px-3 py-2.5 w-full sm:w-auto">Override</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <OverrideModal
        open={!!modal}
        onClose={() => setModal(null)}
        onSubmit={handleOverride}
        loading={saving}
      />
    </div>
  );
}
