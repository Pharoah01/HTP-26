import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client.js';
import { useAuthStore } from '../../store/authStore.js';
import { useToast } from '../../hooks/useToast.js';

const STATUS_DISPLAY = {
  AWAITING_CONSENT: { label: 'Consent Required', color: 'text-yellow-400', icon: '!' },
  CONSENT_SUBMITTED: { label: 'Under Review', color: 'text-purple-2', icon: '...' },
  CONSENT_UNDER_REVIEW: { label: 'Under Review', color: 'text-purple-2', icon: '...' },
  CONSENT_APPROVED: { label: 'Approved', color: 'text-green-400', icon: '' },
  CONSENT_REJECTED: { label: 'Rejected — Resubmit', color: 'text-red-400', icon: '' },
};

export default function HackathonConsentPage() {
  const { user } = useAuthStore();
  const [team, setTeam] = useState(null);
  const [event, setEvent] = useState(null);
  const [consent, setConsent] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const { success, error: toastError } = useToast();

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      // Find hackathon team
      const teamsRes = await api.get('/teams/me');
      const teams = teamsRes.data.data.teams || [];
      const hackathonTeam = teams.find(t => t.event?.day === 'DAY5' || t.event?.name?.toLowerCase().includes('hackathon'));
      if (!hackathonTeam) { setLoading(false); return; }
      setTeam(hackathonTeam);

      // Get event
      const evRes = await api.get(`/events/${hackathonTeam.eventId}`);
      setEvent(evRes.data.data.event);

      // Get consent status
      const consentRes = await api.get(`/hackathon/consent/${hackathonTeam.id}/${hackathonTeam.eventId}`);
      setConsent(consentRes.data.data.consent);
    } catch { }
    setLoading(false);
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') { toastError('Only PDF files allowed'); return; }
    if (file.size > 20 * 1024 * 1024) { toastError('File too large (max 20MB)'); return; }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('teamId', team.id);
    formData.append('eventId', team.eventId);

    try {
      await api.post('/hackathon/consent/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      success('Consent form submitted for review');
      load();
    } catch (err) {
      toastError(err.response?.data?.error?.message || 'Upload failed');
    }
    setUploading(false);
  }

  if (loading) return <div className="skeleton h-64" />;

  if (!team) {
    return (
      <div className="flex flex-col gap-4">
        <Link to="/dashboard" className="text-xs text-purple-2">← Dashboard</Link>
        <div className="card p-6 text-center">
          <p className="text-muted">You are not part of a hackathon team.</p>
          <Link to="/events" className="btn-primary text-xs mt-4 inline-block px-4 py-2.5">Browse Events</Link>
        </div>
      </div>
    );
  }

  const isLeader = team.leaderId === user.id;
  const status = STATUS_DISPLAY[consent?.status] || STATUS_DISPLAY.AWAITING_CONSENT;

  return (
    <div className="flex flex-col gap-6">
      <Link to="/dashboard" className="text-xs text-purple-2">← Dashboard</Link>

      <section className="card relative p-5">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <p className="kicker">24-Hour Hackathon</p>
        <h1 className="glow-title text-xl mt-2">Consent Compliance</h1>
        <p className="text-muted text-xs mt-2">Parent/Guardian consent is required for all team members before participation.</p>
      </section>

      {/* Progress Tracker */}
      <section className="card flex flex-col gap-3 p-4">
        <p className="font-pixel text-xs text-purple-2">Hackathon Progress</p>
        <div className="flex flex-col gap-2">
          <ProgressItem done={true} label="Registration Confirmed" />
          <ProgressItem done={true} label="Team RSVP Confirmed" />
          <ProgressItem done={consent?.status === 'CONSENT_APPROVED'} pending={consent?.status === 'CONSENT_SUBMITTED' || consent?.status === 'CONSENT_UNDER_REVIEW'} label="Consent Approved" />
          <ProgressItem done={consent?.status === 'CONSENT_APPROVED'} label="Eligible For Check-In" />
        </div>
      </section>

      {/* Consent Status */}
      <section className="card flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-purple-2">Consent Status</p>
          <span className={`text-xs font-pixel ${status.color}`}>{status.label}</span>
        </div>

        {consent?.rejectionReason && (
          <div className="border border-red-800 bg-[rgba(60,0,0,0.15)] p-3">
            <p className="text-xs text-red-400">Reason: {consent.rejectionReason}</p>
            <p className="text-xs text-muted mt-1">Please fix the issue and resubmit.</p>
          </div>
        )}

        {/* Download Template */}
        {event?.consentTemplateUrl && (
          <div className="border border-border-accent p-3 flex items-center justify-between">
            <div>
              <p className="text-xs text-text">Consent Form Template</p>
              <p className="text-xs text-muted">Download, fill for all 4 members, scan and upload as single PDF.</p>
            </div>
            <a href={`${import.meta.env.VITE_API_URL}/hackathon/template/${event.id}`}
              className="btn-secondary text-xs px-3 py-2 shrink-0">
              Download
            </a>
          </div>
        )}

        {/* Upload Section — Leader Only, only during RSVP phase */}
        {isLeader && ['RSVP_PENDING', 'FINAL_PENDING', 'AWAITING_CONSENT', 'CONSENT_REJECTED'].includes(consent?.status || 'AWAITING_CONSENT') && (
          <div className="border border-purple/30 p-4 flex flex-col gap-3">
            <p className="text-xs text-text">Upload Signed Consent Form</p>
            <p className="text-xs text-muted">Single PDF containing consent forms for all 4 team members. Upload when you are ready to confirm your RSVP.</p>
            <label className="btn-primary text-xs px-4 py-2.5 text-center cursor-pointer">
              {uploading ? 'Uploading...' : 'Select PDF File'}
              <input type="file" accept=".pdf" onChange={handleUpload} className="hidden" disabled={uploading} />
            </label>
          </div>
        )}

        {/* Submitted — waiting */}
        {consent?.status === 'CONSENT_SUBMITTED' && (
          <div className="border border-purple/30 p-3">
            <p className="text-xs text-muted">Your consent form is being reviewed. You will be notified once approved.</p>
          </div>
        )}

        {/* Approved */}
        {consent?.status === 'CONSENT_APPROVED' && (
          <div className="border border-green-800 bg-[rgba(0,60,0,0.1)] p-3">
            <p className="text-xs text-green-400">Consent approved. Your team is eligible for the hackathon.</p>
          </div>
        )}

        {/* Non-leader message */}
        {!isLeader && ['AWAITING_CONSENT', 'CONSENT_REJECTED'].includes(consent?.status || 'AWAITING_CONSENT') && (
          <div className="border border-border-accent p-3">
            <p className="text-xs text-muted">Your team leader needs to upload the consent form. Contact your team leader.</p>
          </div>
        )}
      </section>

      {/* Team Members */}
      <section className="card flex flex-col gap-3 p-4">
        <p className="font-pixel text-xs text-purple-2">Team: {team.name}</p>
        <div className="flex flex-col gap-1">
          {team.members?.map((m, i) => (
            <p key={i} className="text-xs text-muted">
              {m.user?.profile?.fullName || m.user?.htpId} {m.userId === team.leaderId ? '(Leader)' : ''}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProgressItem({ done, pending, label }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`w-4 h-4 border flex items-center justify-center text-xs ${done ? 'border-green-600 text-green-400' : pending ? 'border-yellow-600 text-yellow-400' : 'border-border-accent text-muted'}`}>
        {done ? '+' : pending ? '~' : ''}
      </span>
      <p className={`text-xs ${done ? 'text-green-400' : pending ? 'text-yellow-400' : 'text-muted'}`}>{label}</p>
    </div>
  );
}
