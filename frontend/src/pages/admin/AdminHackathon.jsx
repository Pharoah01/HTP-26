import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

export default function AdminHackathon() {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [consents, setConsents] = useState([]);
  const [filter, setFilter] = useState('');
  const [consentSearch, setConsentSearch] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const templateInputRef = useRef(null);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    api.get('/events').then(r => {
      const allEvents = r.data.data.events || [];
      // Only show events that require consent (hackathon) — DAY5 or consentRequired flag
      const hackathonEvents = allEvents.filter(e => e.day === 'DAY5' || e.consentRequired);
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

  async function handleTemplateUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') { toastError('Only PDF files are accepted'); return; }
    if (file.size > 20 * 1024 * 1024) { toastError('File too large (max 20MB)'); return; }

    setUploadingTemplate(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('eventId', selectedEvent.id);

    try {
      await api.post('/hackathon/template/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      success('Consent template uploaded successfully');
      // Refresh event list to update consentTemplateUrl
      const r = await api.get('/events');
      const allEvents = r.data.data.events || [];
      const hackathonEvents = allEvents.filter(ev => ev.day === 'DAY5' || ev.consentRequired);
      setEvents(hackathonEvents);
      setSelectedEvent(hackathonEvents.find(ev => ev.id === selectedEvent.id) || hackathonEvents[0]);
    } catch (err) {
      toastError(err.response?.data?.error?.message || 'Template upload failed');
    }
    setUploadingTemplate(false);
    if (templateInputRef.current) templateInputRef.current.value = '';
  }

  if (loading) return <div className="skeleton h-64" />;

  return (
    <div className="flex flex-col gap-6 px-2 sm:px-0">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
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
          <MetricCard label="Capacity" value={dashboard.capacity} color="text-text" />
          <MetricCard label="Total Teams" value={dashboard.totalTeams} color="text-purple" />
          <MetricCard label="Registered" value={dashboard.confirmedTeams} color="text-green-400" />
          <MetricCard label="Waitlisted" value={dashboard.waitlistedTeams} color="text-yellow-400" />
          <MetricCard label="RSVP Confirmed" value={dashboard.rsvpConfirmed} color="text-green-400" />
          <MetricCard label="Consent Approved" value={dashboard.consentApproved} color="text-green-400" />
          <MetricCard label="Pending Review" value={dashboard.pendingReview} color="text-yellow-400" />
          <MetricCard label="Eligible Teams" value={dashboard.eligibleTeams} color="text-purple-2" />
        </div>
      )}

      {/* Consent Template Management — SUPER_ADMIN only */}
      {selectedEvent && isSuperAdmin && (
        <section className="card p-4 flex flex-col gap-3">
          <p className="font-pixel text-xs text-purple-2">Consent Form Template</p>
          {selectedEvent.consentTemplateUrl ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <a
                href={`${import.meta.env.VITE_API_URL}/hackathon/template/${selectedEvent.id}`}
                target="_blank" rel="noopener noreferrer"
                className="text-xs text-green-400 hover:text-green-300"
              >
                ✓ Template uploaded — Download current template
              </a>
              <label className="text-xs border border-border-accent text-muted px-3 py-2 text-center cursor-pointer hover:border-purple-2 hover:text-text transition-colors">
                {uploadingTemplate ? 'Uploading...' : 'Replace Template'}
                <input type="file" ref={templateInputRef} accept=".pdf" onChange={handleTemplateUpload} className="hidden" disabled={uploadingTemplate} />
              </label>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">No consent template uploaded yet. Upload a PDF template that participants will download and sign.</p>
              <label className="btn-primary text-xs py-2.5 text-center cursor-pointer w-fit px-4">
                {uploadingTemplate ? 'Uploading...' : 'Upload Consent Template PDF'}
                <input type="file" ref={templateInputRef} accept=".pdf" onChange={handleTemplateUpload} className="hidden" disabled={uploadingTemplate} />
              </label>
            </div>
          )}
        </section>
      )}

      {/* Filter tabs + Search */}
      <div className="flex flex-wrap gap-2 items-center">
        {['', 'CONSENT_SUBMITTED', 'CONSENT_APPROVED', 'CONSENT_REJECTED', 'AWAITING_CONSENT'].map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`text-xs px-2 py-1 border transition-colors ${filter === s ? 'border-purple text-purple-2' : 'border-border-accent text-muted hover:text-text'}`}>
            {s ? s.replace('CONSENT_', '').replace('_', ' ') : 'All'}
          </button>
        ))}
        <input
          className="input text-sm w-full sm:w-56 ml-auto"
          placeholder="Search team / member / HTP-ID..."
          value={consentSearch}
          onChange={(e) => setConsentSearch(e.target.value)}
        />
      </div>

      {/* Consent list */}
      <div className="flex flex-col gap-3">
        {consents.length === 0 && <p className="text-muted text-sm">No consent submissions found.</p>}
        {consents.filter(c => {
          if (!consentSearch) return true;
          const q = consentSearch.toLowerCase();
          return (
            c.team?.name?.toLowerCase().includes(q) ||
            c.team?.members?.some(m => m.name?.toLowerCase().includes(q) || m.htpId?.toLowerCase().includes(q))
          );
        }).map(c => (
          <div key={c.id} className="card flex flex-col gap-3 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <p className="font-pixel text-xs truncate">{c.team?.name || 'Unknown Team'}</p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {c.team?.members?.map((m, i) => (
                    <span key={i} className="text-xs text-muted">
                      {m.name || m.htpId}
                      {m.registrationStatus && (
                        <span className={`ml-1 text-[0.55rem] ${m.registrationStatus === 'REGISTERED' ? 'text-blue-400' : m.registrationStatus === 'CONFIRMED' ? 'text-green-400' : m.registrationStatus === 'WAITLISTED' ? 'text-yellow-400' : m.registrationStatus === 'CANCELLED' ? 'text-red-400' : 'text-muted'}`}>
                          [{m.registrationStatus}]
                        </span>
                      )}
                      {i < c.team.members.length - 1 && ','}
                    </span>
                  ))}
                </div>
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

            {/* Actions — SUPER_ADMIN only */}
            {isSuperAdmin && (c.status === 'CONSENT_SUBMITTED' || c.status === 'CONSENT_UNDER_REVIEW') && (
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
