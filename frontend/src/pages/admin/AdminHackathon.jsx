import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

export default function AdminHackathon() {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [consents, setConsents] = useState([]);
  const [filter, setFilter] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    api.get('/events').then(r => {
      const hackathonEvents = (r.data.data.events || []).filter(e => e.format === 'TEAM');
      setEvents(hackathonEvents);
      if (hackathonEvents.length > 0) setSelectedEvent(hackathonEvents.find(e => e.slug === 'hackathon') || hackathonEvents[0]);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedEvent) {
      loadDashboard();
      loadConsents();
    }
  }, [selectedEvent, filter]);

  async function loadDashboard() {
    try {
      const r = await api.get(`/hackathon/eligibility/${selectedEvent.id}`);
      setDashboard(r.data.data);
    } catch { setDashboard(null); }
  }

  async function loadConsents() {
    try {
      const params = new URLSearchParams({ eventId: selectedEvent.id });
      if (filter) params.append('status', filter);
      const r = await api.get(`/hackathon/consents?${params}`);
      setConsents(r.data.data.consents || []);
    } catch { setConsents([]); }
  }

  async function handleReview() {
    if (!reviewTarget) return;
    try {
      await api.patch(`/hackathon/consent/${reviewTarget.id}/review`, {
        action: reviewAction,
        notes: reviewNotes || undefined,
        rejectionReason: reviewAction === 'reject' ? rejectionReason : undefined,
      });
      success(reviewAction === 'approve' ? 'Consent approved' : 'Consent rejected');
      setReviewTarget(null);
      setReviewNotes('');
      setRejectionReason('');
      loadDashboard();
      loadConsents();
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
  }

  if (loading) return <div className="skeleton h-64" />;

  return (
    <div className="flex flex-col gap-6 px-2 sm:px-0">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <h1 className="glow-title text-lg sm:text-2xl">Hackathon Consent Management</h1>

      {/* Event selector */}
      <div className="flex flex-wrap gap-2">
        {events.map(ev => (
          <button key={ev.id} type="button" onClick={() => setSelectedEvent(ev)}
            className={`text-xs px-3 py-2.5 border font-pixel transition-colors ${selectedEvent?.id === ev.id ? 'border-purple text-purple bg-[rgba(111,53,255,0.12)]' : 'border-border-accent text-muted hover:border-purple-2'}`}>
            {ev.name}
          </button>
        ))}
      </div>

      {/* Eligibility Dashboard */}
      {dashboard && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <MetricCard label="Capacity (Teams)" value={dashboard.capacity} color="text-text" />
          <MetricCard label="Total Teams" value={dashboard.totalTeams} color="text-purple" />
          <MetricCard label="Confirmed" value={dashboard.confirmedTeams} color="text-green-400" />
          <MetricCard label="Waitlisted" value={dashboard.waitlistedTeams} color="text-yellow-400" />
          <MetricCard label="RSVP Confirmed" value={dashboard.rsvpConfirmed} color="text-green-400" />
          <MetricCard label="Consent Approved" value={dashboard.consentApproved} color="text-green-400" />
          <MetricCard label="Pending Review" value={dashboard.pendingReview} color="text-yellow-400" />
          <MetricCard label="Eligible Teams" value={dashboard.eligibleTeams} color="text-purple-2" />
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-1 flex-wrap">
        {['', 'CONSENT_SUBMITTED', 'CONSENT_APPROVED', 'CONSENT_REJECTED', 'AWAITING_CONSENT'].map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`text-xs px-2 py-1 border transition-colors ${filter === s ? 'border-purple text-purple-2' : 'border-border-accent text-muted hover:text-text'}`}>
            {s ? s.replace('CONSENT_', '').replace('_', ' ') : 'All'}
          </button>
        ))}
      </div>

      {/* Consent list */}
      <div className="flex flex-col gap-3">
        {consents.length === 0 && <p className="text-muted text-sm">No consent submissions found.</p>}
        {consents.map(c => (
          <div key={c.id} className="card flex flex-col gap-3 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <p className="font-pixel text-xs truncate">{c.team?.name || 'Unknown Team'}</p>
                <p className="text-xs text-muted mt-1 break-words">
                  {c.team?.members?.map(m => m.name || m.htpId).join(', ')}
                </p>
              </div>
              <span className={`text-xs font-pixel shrink-0 ${c.status === 'CONSENT_APPROVED' ? 'text-green-400' : c.status === 'CONSENT_REJECTED' ? 'text-red-400' : 'text-yellow-400'}`}>
                {c.status.replace('CONSENT_', '')}
              </span>
            </div>

            {c.fileName && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                <a href={`${import.meta.env.VITE_API_URL}/hackathon/consent/download/${c.id}`} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-2 hover:text-purple truncate">
                  {c.fileName} ({Math.round(c.fileSize / 1024)}KB)
                </a>
                {c.uploadedAt && <span className="text-xs text-muted shrink-0">Uploaded: {new Date(c.uploadedAt).toLocaleString()}</span>}
              </div>
            )}

            {c.rejectionReason && (
              <p className="text-xs text-red-400">Rejection: {c.rejectionReason}</p>
            )}

            {/* Actions */}
            {(c.status === 'CONSENT_SUBMITTED' || c.status === 'CONSENT_UNDER_REVIEW') && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setReviewTarget(c); setReviewAction('approve'); }}
                  className="text-xs border border-green-700 text-green-400 px-3 py-2 hover:bg-green-900/20 flex-1 sm:flex-none">Approve</button>
                <button type="button" onClick={() => { setReviewTarget(c); setReviewAction('reject'); }}
                  className="text-xs border border-red-700 text-red-400 px-3 py-2 hover:bg-red-900/20 flex-1 sm:flex-none">Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4" onClick={() => setReviewTarget(null)}>
          <div className="card w-full sm:max-w-md flex flex-col gap-4 p-5 rounded-t-lg sm:rounded-none max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <p className="font-pixel text-xs text-purple-2">{reviewAction === 'approve' ? 'Approve Consent' : 'Reject Consent'}</p>
            <p className="text-xs text-muted">Team: {reviewTarget.team?.name}</p>

            {reviewAction === 'reject' && (
              <div className="flex flex-col gap-1">
                <p className="text-xs text-red-400">Rejection Reason</p>
                <select className="input text-sm" value={rejectionReason} onChange={e => setRejectionReason(e.target.value)}>
                  <option value="">Select reason...</option>
                  <option value="Missing signature">Missing signature</option>
                  <option value="Missing parent information">Missing parent information</option>
                  <option value="Unreadable scan">Unreadable scan</option>
                  <option value="Wrong file uploaded">Wrong file uploaded</option>
                  <option value="Incomplete submission">Incomplete submission</option>
                  <option value="Missing team member form">Missing team member form</option>
                </select>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted">Notes (optional)</p>
              <textarea className="input text-sm resize-none" rows={2} value={reviewNotes} onChange={e => setReviewNotes(e.target.value)} />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button type="button" onClick={handleReview}
                className={`flex-1 text-xs py-2.5 border ${reviewAction === 'approve' ? 'border-green-700 text-green-400' : 'border-red-700 text-red-400'}`}>
                {reviewAction === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
              </button>
              <button type="button" onClick={() => setReviewTarget(null)} className="btn-secondary text-xs px-4 py-2.5 sm:flex-none">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, color }) {
  return (
    <div className="border border-border-accent p-3 text-center">
      <p className={`font-pixel text-lg ${color}`}>{value}</p>
      <p className="text-xs text-muted mt-1">{label}</p>
    </div>
  );
}
