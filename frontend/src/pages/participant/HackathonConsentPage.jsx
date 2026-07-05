import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client.js';
import { useAuthStore } from '../../store/authStore.js';
import { useToast } from '../../hooks/useToast.js';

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
      const teamsRes = await api.get('/teams/me');
      const teams = teamsRes.data.data.teams || [];
      const hackathonTeam = teams.find(t => t.event?.day === 'DAY5' || t.event?.name?.toLowerCase().includes('hackathon'));
      if (!hackathonTeam) { setLoading(false); return; }
      setTeam(hackathonTeam);

      const evRes = await api.get(`/events/${hackathonTeam.eventId}`);
      setEvent(evRes.data.data.event);

      const consentRes = await api.get(`/hackathon/consent/${hackathonTeam.id}/${hackathonTeam.eventId}`);
      setConsent(consentRes.data.data.consent);
    } catch { }
    setLoading(false);
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') { toastError('Only PDF files are accepted'); return; }
    if (file.size > 20 * 1024 * 1024) { toastError('File too large (max 20MB)'); return; }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('teamId', team.id);
    formData.append('eventId', team.eventId);

    try {
      await api.post('/hackathon/consent/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      success('Consent form submitted successfully');
      load();
    } catch (err) {
      toastError(err.response?.data?.error?.message || 'Upload failed');
    }
    setUploading(false);
  }

  if (loading) return <div className="skeleton h-64" />;

  if (!team) {
    return (
      <div className="flex flex-col gap-4 max-w-lg mx-auto px-4 py-8">
        <Link to="/dashboard" className="text-xs text-purple-2">← Dashboard</Link>
        <div className="card p-6 text-center">
          <p className="text-muted text-sm">You are not part of a hackathon team.</p>
          <Link to="/events" className="btn-primary text-xs mt-4 inline-block px-4 py-2.5">Browse Events</Link>
        </div>
      </div>
    );
  }

  const isLeader = team.leaderId === user.id;
  const consentStatus = consent?.status || 'AWAITING_CONSENT';

  // Determine participant-facing state
  const state = getParticipantState(consentStatus);

  return (
    <div className="flex flex-col gap-6 max-w-lg mx-auto px-4 py-8">
      <Link to="/dashboard" className="text-xs text-purple-2">← Dashboard</Link>

      {/* Event Card */}
      <section className="card relative p-5 space-y-4">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />

        {/* Event Info */}
        <div className="space-y-1 min-w-0">
          <h1 className="font-pixel text-sm text-text break-words">{event?.name || 'Zero X Hackathon'}</h1>
          <p className="text-xs text-muted truncate">{team.name} · {event?.venue || 'Venue TBA'}</p>
        </div>

        {/* Status */}
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${state.dotColor}`} />
          <span className={`text-xs font-pixel ${state.textColor}`}>{state.label}</span>
        </div>

        {/* Content based on state */}
        {consentStatus === 'AWAITING_CONSENT' && (
          <ConsentRequired
            event={event}
            isLeader={isLeader}
            uploading={uploading}
            onUpload={handleUpload}
          />
        )}

        {consentStatus === 'CONSENT_SUBMITTED' && (
          <div className="space-y-3 pt-2">
            <ConsentUnderReview />
            {isLeader && (
              <label className="block btn-secondary text-xs py-2.5 text-center cursor-pointer">
                {uploading ? 'Uploading...' : 'Re-upload Consent PDF'}
                <input type="file" accept=".pdf" onChange={handleUpload} className="hidden" disabled={uploading} />
              </label>
            )}
          </div>
        )}

        {consentStatus === 'CONSENT_UNDER_REVIEW' && (
          <div className="space-y-3 pt-2">
            <ConsentUnderReview />
            {isLeader && (
              <label className="block btn-secondary text-xs py-2.5 text-center cursor-pointer">
                {uploading ? 'Uploading...' : 'Re-upload Consent PDF'}
                <input type="file" accept=".pdf" onChange={handleUpload} className="hidden" disabled={uploading} />
              </label>
            )}
          </div>
        )}

        {consentStatus === 'CONSENT_APPROVED' && (
          <ConsentApproved />
        )}

        {consentStatus === 'CONSENT_REJECTED' && (
          <ConsentRejected
            reason={consent?.rejectionReason}
            event={event}
            isLeader={isLeader}
            uploading={uploading}
            onUpload={handleUpload}
          />
        )}
      </section>

      {/* Team Members */}
      <section className="card p-4 space-y-3">
        <p className="text-xs text-muted font-pixel">Team Members</p>
        <div className="space-y-1.5">
          {team.members?.map((m, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-muted">
              <span className="text-text">{m.user?.profile?.fullName || m.user?.htpId}</span>
              {m.userId === team.leaderId && <span className="text-purple-2">(Leader)</span>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function getParticipantState(status) {
  switch (status) {
    case 'AWAITING_CONSENT':
      return { label: 'Action Required', dotColor: 'bg-yellow-400', textColor: 'text-yellow-400' };
    case 'CONSENT_SUBMITTED':
    case 'CONSENT_UNDER_REVIEW':
      return { label: 'Under Review', dotColor: 'bg-purple-400 animate-pulse', textColor: 'text-purple-2' };
    case 'CONSENT_APPROVED':
      return { label: 'Approved', dotColor: 'bg-green-400', textColor: 'text-green-400' };
    case 'CONSENT_REJECTED':
      return { label: 'Action Required', dotColor: 'bg-red-400', textColor: 'text-red-400' };
    default:
      return { label: 'Pending', dotColor: 'bg-muted', textColor: 'text-muted' };
  }
}

function ConsentRequired({ event, isLeader, uploading, onUpload }) {
  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-2">
        <p className="text-sm text-text">Consent Form Required</p>
        <p className="text-xs text-muted leading-relaxed">
          All team members must submit signed consent forms before participation.
        </p>
        <p className="text-xs text-yellow-400/80 leading-relaxed">
          Note: Team leader must combine all team members' signed consent forms into a single PDF and upload it. Maximum file size: 20 MB.
        </p>
      </div>

      {/* Download template */}
      {event?.consentTemplateUrl && (
        <a
          href={`${import.meta.env.VITE_API_URL}/hackathon/template/${event.id}`}
          className="block border border-border-accent text-xs py-2.5 text-center text-purple-2 hover:border-purple hover:bg-purple/5 transition-colors"
        >
          Download Consent Form
        </a>
      )}

      {/* Upload — leader only */}
      {isLeader ? (
        <label className="block btn-primary text-xs py-2.5 text-center cursor-pointer">
          {uploading ? 'Uploading...' : 'Upload Consent PDF'}
          <input type="file" accept=".pdf" onChange={onUpload} className="hidden" disabled={uploading} />
        </label>
      ) : (
        <p className="text-xs text-muted border border-border-accent p-3">
          Your team leader will upload the consent form on behalf of the team.
        </p>
      )}
    </div>
  );
}

function ConsentUnderReview() {
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-text">Consent submitted successfully</p>
      <p className="text-xs text-muted leading-relaxed">
        Your consent documents have been submitted. Our team is currently reviewing your submission. You will receive a notification once the review is complete.
      </p>
      <p className="text-xs text-muted leading-relaxed">
        Need to re-upload? You can submit a new file below — it will replace the previous submission.
      </p>
    </div>
  );
}

function ConsentApproved() {
  return (
    <div className="space-y-3 pt-2">
      <p className="text-sm text-green-400">Consent approved</p>
      <p className="text-xs text-muted leading-relaxed">
        Your consent documents have been approved. You are cleared for hackathon participation.
      </p>
    </div>
  );
}

function ConsentRejected({ reason, event, isLeader, uploading, onUpload }) {
  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-2">
        <p className="text-sm text-text">Consent requires correction</p>
        {reason && (
          <div className="border border-red-800/50 bg-red-900/10 p-3">
            <p className="text-xs text-red-300">{reason}</p>
          </div>
        )}
        <p className="text-xs text-muted leading-relaxed">
          Please review the feedback and upload a corrected document.
        </p>
      </div>

      {/* Download template again */}
      {event?.consentTemplateUrl && (
        <a
          href={`${import.meta.env.VITE_API_URL}/hackathon/template/${event.id}`}
          className="block border border-border-accent text-xs py-2.5 text-center text-purple-2 hover:border-purple hover:bg-purple/5 transition-colors"
        >
          Download Consent Form
        </a>
      )}

      {/* Re-upload — leader only */}
      {isLeader ? (
        <label className="block btn-primary text-xs py-2.5 text-center cursor-pointer">
          {uploading ? 'Uploading...' : 'Upload Corrected PDF'}
          <input type="file" accept=".pdf" onChange={onUpload} className="hidden" disabled={uploading} />
        </label>
      ) : (
        <p className="text-xs text-muted border border-border-accent p-3">
          Your team leader will upload the corrected consent form.
        </p>
      )}
    </div>
  );
}
