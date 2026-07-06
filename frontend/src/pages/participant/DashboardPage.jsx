import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { registrationsApi, rsvpApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import { useParticipantStore } from '../../store/participantStore.js';
import { useToast } from '../../hooks/useToast.js';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import api from '../../api/client.js';

const STATUS_BADGE = {
  REGISTERED: 'badge-purple', CONFIRMED: 'badge-green', PENDING: 'badge-yellow', CANCELLED: 'badge-red',
  WAITLISTED: 'badge-yellow', REJECTED: 'badge-red',
  RSVP_PENDING: 'badge-yellow', RSVP_CONFIRMED: 'badge-green', RSVP_DECLINED: 'badge-red',
  RSVP_EXPIRED: 'badge-red',
  CHECKED_IN: 'badge-green', ATTENDED: 'badge-green', NO_SHOW: 'badge-red',
};


const STATUS_LABEL = {
  REGISTERED: 'Registered',
  CONFIRMED: 'Confirmed',
  PENDING: 'Pending',
  CANCELLED: 'Cancelled',
  WAITLISTED: 'Waitlisted',
  REJECTED: 'Not Selected',
  RSVP_PENDING: 'Action Required',
  RSVP_CONFIRMED: 'Confirmed',
  RSVP_DECLINED: 'Declined',
  RSVP_EXPIRED: 'Expired',
  CHECKED_IN: 'Checked In',
  ATTENDED: 'Attended',
  NO_SHOW: 'Absent',
};
const ATTEND_BADGE = { PRESENT: 'badge-green', ABSENT: 'badge-red', REPLACED: 'badge-yellow', EXCUSED: 'badge' };

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { regs, team, teams, loading, loaded, load, refresh } = useParticipantStore();
  const { warn, error: toastError, success } = useToast();

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling]     = useState(false);
  const [copied, setCopied]             = useState(false);

  useEffect(() => { if (!loaded) load(); }, [loaded]);

  async function confirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await registrationsApi.cancel(cancelTarget);
      await refresh();
      warn('Registration cancelled');
      setCancelTarget(null);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to cancel');
    } finally {
      setCancelling(false);
    }
  }

  function copyHtpId() {
    if (!user?.htpId) return;
    navigator.clipboard.writeText(user.htpId).then(() => {
      setCopied(true);
      success('HTP-ID copied');
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  // Check if user is team leader for a given registration
  function isLeaderForReg(reg) {
    if (!reg.team) return true; // individual event — user can cancel their own
    // For team events, only the leader can cancel (cancels the whole team)
    const t = teams?.find((t) => t.id === reg.teamId || t.name === reg.team?.name);
    return t?.leaderId === user?.id;
  }

  if (loading && !loaded) return <div className="skeleton h-64" />;

  const avatar = user?.profile?.avatarUrl;
  const name   = user?.profile?.fullName || user?.email;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 md:gap-8">

      {/* Cancel registration confirmation */}
      <ConfirmModal
        open={!!cancelTarget}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
        title="Cancel Registration"
        message="Cancel this registration? For team events, this cancels the whole team. You can re-register if slots remain."
        confirmLabel="Yes, Cancel"
        cancelLabel="Keep Registration"
        variant="warning"
        loading={cancelling}
      />

      {/* Identity card */}
      <section className="card relative overflow-hidden p-3 sm:p-4 md:p-6">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {avatar
              ? <img src={avatar} alt={name} className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-purple object-cover shrink-0" referrerPolicy="no-referrer" />
              : <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-border-accent bg-surface flex items-center justify-center font-pixel text-purple shrink-0" style={{ fontSize: '0.8rem' }}>{name?.[0]?.toUpperCase() || '?'}</div>
            }
            <div className="flex flex-col gap-0.5 flex-1 min-w-0">
              <p className="kicker">Dashboard</p>
              <p className="font-pixel text-text leading-tight truncate" style={{ fontSize: '0.65rem' }}>{name}</p>
            </div>
          </div>
          <div className="flex items-center gap-0">
            <div
              onClick={copyHtpId}
              className="flex items-center gap-2 bg-[rgba(111,53,255,0.08)] border border-border-accent px-3 py-1.5 cursor-pointer hover:border-purple-2 transition-colors"
              title="Tap to copy"
            >
              <span className="font-pixel text-purple-2" style={{ fontSize: '0.6rem' }}>
                {copied ? 'Copied!' : user?.htpId}
              </span>
              {!copied && (
                <span className="text-muted text-xs font-mono opacity-60">copy</span>
              )}
            </div>
          </div>
          {user?.profile?.collegeName && <p className="text-xs text-muted">{user.profile.collegeName}</p>}
        </div>
      </section>

      {/* RSVP action banner — show if any registration is RSVP_PENDING */}
      {regs.some(r => r.status === 'RSVP_PENDING') && (
        <div className="border border-purple/60 bg-purple/10 p-4 flex flex-col gap-2">
          <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Confirm Your Attendance</p>
          <p className="text-xs text-text leading-relaxed">
            Your registration has been confirmed. Please scroll down and click <strong className="text-purple-2">Confirm Attendance</strong> below to secure your spot and get your QR ticket for event day.
          </p>
          <p className="text-xs text-muted">If you cannot attend, please decline so others on the waitlist can take your spot.</p>
        </div>
      )}

      {/* Email spam notice */}
      <div className="border border-yellow-700/60 bg-yellow-900/10 p-3 flex items-start gap-2">
        <span className="text-yellow-400 shrink-0">!</span>
        <p className="text-xs text-yellow-200/80 leading-relaxed">
          Not receiving emails? Please check your <strong className="text-yellow-400">Spam</strong> or <strong className="text-yellow-400">Promotions</strong> folder. Mark emails from HTP as "Not Spam" to receive future updates in your inbox.
        </p>
      </div>

      {/* Registrations */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base sm:text-lg">My Registrations</h2>
          <div className="flex gap-3">
            <Link to="/teams" className="text-xs text-purple-2 hover:text-muted">Teams</Link>
            <Link to="/events" className="text-xs text-purple-2 hover:text-muted">+ Register</Link>
          </div>
        </div>
        {regs.length === 0
          ? <p className="text-muted text-sm">No registrations yet. <Link to="/events" className="text-purple-2">Browse events</Link></p>
          : regs.map((r) => (
            <div key={r.id} className="card flex flex-col gap-3 p-3 sm:p-4">
              {/* Event info */}
              <div className="flex flex-col gap-1">
                <p className="font-pixel text-xs">{r.event.name}</p>
                <p className="text-muted text-xs">{r.event.day} · {r.event.venue}</p>
                {r.team && <p className="text-xs text-purple-2">Team: {r.team.name}</p>}
                {r.status === 'CONFIRMED' && r.event.building && (
                  <p className="text-xs text-muted">{r.event.building}{r.event.room ? ` · ${r.event.room}` : ''}{r.event.reportingTime ? ` · Report by ${r.event.reportingTime}` : ''}</p>
                )}
              </div>
              {/* Status + actions row */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`${STATUS_BADGE[r.status] || 'badge'} text-xs`}>{STATUS_LABEL[r.status] || r.status}</span>
                {r.attendance && r.attendance.status !== 'ABSENT' && <span className={`${ATTEND_BADGE[r.attendance.status] || 'badge'} text-xs`}>{r.attendance.status}</span>}
              </div>
              {/* Action buttons — full width on mobile */}
              {/* Attendance Confirmation — for team events, only leader responds */}
              {['RSVP_PENDING'].includes(r.status) && isLeaderForReg(r) && (
                <div className="border border-yellow-800 bg-[rgba(60,50,0,0.15)] p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <p className="font-pixel text-xs text-yellow-400 uppercase tracking-widest">
                      Confirm Attendance
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    Please confirm that you are planning to attend {r.event.name}.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await rsvpApi.respond({ registrationId: r.id, response: 'confirmed' });
                          success('Attendance confirmed');
                          refresh();
                        } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
                      }}
                      className="btn-primary text-xs py-2.5 flex-1"
                    >
                      Confirm Attendance
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await rsvpApi.respond({ registrationId: r.id, response: 'declined' });
                          warn('You have declined attendance');
                          refresh();
                        } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
                      }}
                      className="btn-danger text-xs py-2.5 flex-1"
                    >
                      Decline Participation
                    </button>
                  </div>
                </div>
              )}
              {/* QR + actions — QR only after RSVP_CONFIRMED */}
              {['RSVP_CONFIRMED'].includes(r.status) && (
                <div className="flex flex-col gap-2">
                  <Link to={`/my-qr/${r.event.id}`} className="btn-secondary text-xs py-2.5 text-center flex-1">
                    QR Ticket
                  </Link>
                  {(() => {
                    const waLinks = {
                      'Expert Talk': 'https://chat.whatsapp.com/GtljTZoCQwd65aZNSyZcjX',
                      'Masterclass': 'https://chat.whatsapp.com/E311whh8XpWIcoNSX7U41L',
                      'CSS Battle': 'https://chat.whatsapp.com/EMvIWjOO5zA7vcBUTxDvdW',
                      'Wargames CTF': 'https://chat.whatsapp.com/I5vrJr3uEukFRR5bXLTNP5',
                      'ZeroX Hackathon': 'https://chat.whatsapp.com/CbycjzLVSDr8TOVIMq67cb',
                    };
                    const waLink = waLinks[r.event.name];
                    return waLink ? (
                      <a href={waLink} target="_blank" rel="noopener noreferrer" className="text-xs py-2.5 text-center flex-1 border border-green-700 text-green-400 hover:bg-green-900/20 transition-colors">
                        Join WhatsApp Group
                      </a>
                    ) : null;
                  })()}
                  {r.event.mapsUrl && (
                    <a href={r.event.mapsUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs py-2.5 text-center flex-1">
                      Open Directions
                    </a>
                  )}
                  {!r.attendance && isLeaderForReg(r) && (
                    <button type="button" onClick={() => setCancelTarget(r.id)} className="btn-danger text-xs py-2.5 flex-1">
                      Cancel
                    </button>
                  )}
                </div>
              )}
              {/* Actions for confirmed (pre-RSVP) */}
              {['CONFIRMED', 'REGISTERED'].includes(r.status) && (
                <div className="flex flex-col gap-2">
                  {!r.attendance && isLeaderForReg(r) && (
                    <button type="button" onClick={() => setCancelTarget(r.id)} className="btn-danger text-xs py-2.5 flex-1">
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        }
      </section>

      {/* Hackathon Consent — integrated into registration flow */}
      {regs.some(r => (r.event?.slug === 'hackathon' || r.event?.day === 'DAY5') && !['CANCELLED', 'REJECTED'].includes(r.status)) && (
        <HackathonConsentCard user={user} />
      )}

      {/* Team */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg">My Team</h2>
          <Link to="/teams" className="text-xs text-purple-2 hover:text-muted">Manage</Link>
        </div>
        {team ? (
          <div className="card flex flex-col gap-3 p-3 sm:p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="font-pixel text-xs truncate">{team.name}</p>
              <span className="badge text-xs shrink-0">{team.event?.name}</span>
            </div>
            <p className="text-xs text-muted">{team.members?.length}/{team.event?.teamMaxSize || '?'} members · {team.leaderId === user?.id ? 'You are the leader' : 'Member'}</p>
            {team.members?.map((m) => {
              const uid = m.user?.id || m.userId;
              return (
                <div key={uid} className="flex items-center gap-2 text-xs text-muted flex-wrap min-w-0">
                  <span className="truncate">{m.user?.profile?.fullName || m.user?.email}</span>
                  <span className="text-border-accent font-mono truncate">{m.user?.htpId}</span>
                  {team.leaderId === uid && <span className="badge-purple text-xs shrink-0">Leader</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card flex flex-col gap-2 p-4">
            <p className="text-muted text-sm">No team yet.</p>
            <Link to="/teams" className="btn-secondary text-xs w-fit px-3 py-2">Create or Join Team</Link>
          </div>
        )}
      </section>

      {/* Certificates */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg">Certificates</h2>
          <Link to="/certificates" className="text-xs text-purple-2 hover:text-muted">View</Link>
        </div>
        <div className="card flex items-start gap-3 border-purple p-4">
          <p className="text-sm text-muted">
            Emailed <span className="text-text">5 days after each event</span>. Check your inbox.
          </p>
        </div>
      </section>

    </div>
  );
}

function HackathonConsentCard({ user }) {
  const [consent, setConsent] = useState(null);
  const [team, setTeam] = useState(null);
  const [event, setEvent] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { success, error: toastError } = useToast();

  useEffect(() => { loadConsent(); }, []);

  async function loadConsent() {
    try {
      const teamsRes = await api.get('/teams/me');
      const teams = teamsRes.data.data.teams || [];
      const hackathonTeam = teams.find(t => t.event?.day === 'DAY5' || t.event?.name?.toLowerCase().includes('hackathon'));
      if (!hackathonTeam) { setLoaded(true); return; }
      setTeam(hackathonTeam);

      const evRes = await api.get(`/events/${hackathonTeam.eventId}`);
      setEvent(evRes.data.data.event);

      const consentRes = await api.get(`/hackathon/consent/${hackathonTeam.id}/${hackathonTeam.eventId}`);
      setConsent(consentRes.data.data.consent);
    } catch { }
    setLoaded(true);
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
      loadConsent();
    } catch (err) {
      toastError(err.response?.data?.error?.message || 'Upload failed');
    }
    setUploading(false);
  }

  if (!loaded || !team) return null;

  const isLeader = team.leaderId === user.id;
  const status = consent?.status || 'AWAITING_CONSENT';

  // Status display config — participant-friendly
  const statusConfig = {
    AWAITING_CONSENT: { label: 'Action Required', dot: 'bg-yellow-400', text: 'text-yellow-400' },
    CONSENT_SUBMITTED: { label: 'Under Review', dot: 'bg-purple-400 animate-pulse', text: 'text-purple-2' },
    CONSENT_UNDER_REVIEW: { label: 'Under Review', dot: 'bg-purple-400 animate-pulse', text: 'text-purple-2' },
    CONSENT_APPROVED: { label: 'Approved', dot: 'bg-green-400', text: 'text-green-400' },
    CONSENT_REJECTED: { label: 'Action Required', dot: 'bg-red-400', text: 'text-red-400' },
  };
  const display = statusConfig[status] || statusConfig.AWAITING_CONSENT;

  return (
    <section className="card p-4 space-y-4">
      {/* Header — event info + status */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <p className="font-pixel text-xs text-text">{event?.name || 'Zero X Hackathon'}</p>
          <p className="text-xs text-muted">Team: {team.name}</p>
          {event?.venue && <p className="text-xs text-muted">{event.venue}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`w-2 h-2 rounded-full ${display.dot}`} />
          <span className={`text-[0.6rem] font-pixel ${display.text} whitespace-nowrap`}>{display.label}</span>
        </div>
      </div>

      {/* State-specific content */}
      {(status === 'AWAITING_CONSENT' || status === 'CONSENT_REJECTED') && (
        <div className="space-y-3">
          {status === 'CONSENT_REJECTED' && consent?.rejectionReason && (
            <div className="border border-red-800/50 bg-red-900/10 p-3">
              <p className="text-xs text-red-300">Your submission requires correction: {consent.rejectionReason}</p>
            </div>
          )}

          <p className="text-xs text-muted leading-relaxed">
            {status === 'AWAITING_CONSENT'
              ? 'All team members must submit signed consent forms before participation.'
              : 'Please review the feedback and upload a corrected document.'
            }
          </p>
          {status === 'AWAITING_CONSENT' && (
            <p className="text-xs text-yellow-400/80 leading-relaxed">
              Note: Team leader must combine all members' signed consent forms into a single PDF and upload it. Maximum file size: 20 MB.
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2">
            {event?.consentTemplateUrl && (
              <a
                href={`${import.meta.env.VITE_API_URL}/hackathon/template/${event.id}`}
                className="border border-border-accent text-xs py-2.5 text-center text-purple-2 hover:border-purple hover:bg-purple/5 transition-colors"
              >
                Download Consent Form
              </a>
            )}
            {isLeader ? (
              <label className="btn-primary text-xs py-2.5 text-center cursor-pointer">
                {uploading ? 'Uploading...' : status === 'CONSENT_REJECTED' ? 'Upload Corrected PDF' : 'Upload Consent PDF'}
                <input type="file" accept=".pdf" onChange={handleUpload} className="hidden" disabled={uploading} />
              </label>
            ) : (
              <p className="text-xs text-muted border border-border-accent p-2.5 text-center">
                Your team leader will upload the consent form.
              </p>
            )}
          </div>
        </div>
      )}

      {(status === 'CONSENT_SUBMITTED' || status === 'CONSENT_UNDER_REVIEW') && (
        <div className="space-y-2">
          <p className="text-xs text-muted leading-relaxed">
            Your consent documents have been submitted. Our team is currently reviewing your submission. You will receive a notification once the review is complete.
          </p>
        </div>
      )}

      {status === 'CONSENT_APPROVED' && (
        <div className="space-y-2">
          <p className="text-xs text-green-400/80 leading-relaxed">
            Your consent documents have been approved. You are cleared for hackathon participation.
          </p>
          <Link to="/hackathon-consent" className="text-xs text-purple-2 hover:text-muted">
            View Details →
          </Link>
        </div>
      )}
    </section>
  );
}
