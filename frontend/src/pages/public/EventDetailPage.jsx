import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { eventsApi, registrationsApi, teamsApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import { useToast } from '../../hooks/useToast.js';

function InviteCopyBox({ code }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-purple-2 uppercase tracking-widest">Invite Code</p>
      <div className="flex items-center border border-border-accent overflow-hidden">
        <span className="flex-1 font-mono text-xs text-purple-2 bg-bg px-3 py-2 select-all truncate">{code}</span>
        <button
          onClick={copy}
          className={`px-3 py-2 text-xs font-pixel border-l border-border-accent transition-colors ${copied ? 'bg-green-900 text-green-400' : 'bg-surface text-muted hover:text-text hover:bg-[#1a1235]'}`}
        >
          {copied ? '✓ Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

export default function EventDetailPage() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const { success, error: toastError } = useToast();

  const [event, setEvent]       = useState(null);
  const [loading, setLoading]   = useState(true);
  const [agreed, setAgreed]     = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registered, setRegistered]   = useState(false);
  const [regStatus, setRegStatus]     = useState(null);
  const [error, setError]       = useState('');
  const [capacity, setCapacity] = useState(null);

  const [myTeam, setMyTeam]     = useState(null);
  const [teamMode, setTeamMode] = useState(null);
  const [teamName, setTeamName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamMsg, setTeamMsg]   = useState('');

  const registeringRef = useRef(false);

  useEffect(() => {
    // Reset state when navigating between events
    setRegistered(false);
    setRegStatus(null);
    setError('');
    setEvent(null);
    setCapacity(null);
    setMyTeam(null);
    setTeamMode(null);
    setTeamMsg('');
    setAgreed(false);
    setLoading(true);

    eventsApi.detailById(id)
      .then(async (r) => {
        const ev = r.data.data.event;
        setEvent(ev);
        registrationsApi.capacity(ev.id).then((c) => setCapacity(c.data.data)).catch(() => {});
        if (user) {
          try {
            const regsRes = await registrationsApi.mine();
            const existing = regsRes.data.data.registrations.find((reg) => reg.event.id === ev.id);
            if (existing) {
              setRegStatus(existing.status);
              if (['CONFIRMED', 'REGISTERED', 'RSVP_PENDING', 'RSVP_CONFIRMED'].includes(existing.status)) setRegistered(true);
            }
          } catch { /* ignore */ }
        }
      })
      .finally(() => setLoading(false));
  }, [id, user]);

  useEffect(() => {
    if (!user || !event || event.format !== 'TEAM') return;
    teamsApi.mine().then((r) => {
      const teams = r.data.data.teams || (r.data.data.team ? [r.data.data.team] : []);
      const t = teams.find((tm) => tm.eventId === event.id || tm.event?.id === event.id);
      if (t) setMyTeam(t);
    }).catch(() => {});
  }, [user, event]);

  async function handleCreateTeam() {
    if (!teamName.trim()) return;
    setTeamLoading(true); setTeamMsg('');
    try {
      await teamsApi.create({ name: teamName.trim(), eventId: event.id });
      const r2 = await teamsApi.mine();
      const teams = r2.data.data.teams || (r2.data.data.team ? [r2.data.data.team] : []);
      const t = teams.find((tm) => tm.eventId === event.id || tm.event?.id === event.id);
      setMyTeam(t || null);
      setTeamMsg('Team created! Share your invite code with teammates.');
      setTeamMode(null);
    } catch (e) {
      setTeamMsg(e.response?.data?.error?.message || 'Failed to create team');
    } finally {
      setTeamLoading(false);
    }
  }

  async function handleJoinTeam() {
    if (!inviteCode.trim()) return;
    setTeamLoading(true); setTeamMsg('');
    try {
      await teamsApi.join(inviteCode.trim());
      const r = await teamsApi.mine();
      const teams = r.data.data.teams || (r.data.data.team ? [r.data.data.team] : []);
      const t = teams.find((tm) => tm.eventId === event.id || tm.event?.id === event.id);
      if (t) setMyTeam(t);
      setTeamMsg('Joined team!');
      setTeamMode(null);
    } catch (e) {
      setTeamMsg(e.response?.data?.error?.message || 'Failed to join team');
    } finally {
      setTeamLoading(false);
    }
  }

  const [showTeamConfirm, setShowTeamConfirm] = useState(false);
  const [showIndividualConfirm, setShowIndividualConfirm] = useState(false);
  const [rulesAgreed, setRulesAgreed] = useState(false);

  async function handleRegister() {
    // For team events, show team confirmation modal first
    if (event?.format === 'TEAM' && myTeam && !showTeamConfirm) {
      setShowTeamConfirm(true);
      return;
    }
    // For individual events, show individual confirmation modal first
    if (event?.format === 'INDIVIDUAL' && !showIndividualConfirm && !showTeamConfirm) {
      setShowIndividualConfirm(true);
      return;
    }

    // Hard guard — prevent any duplicate calls
    if (registeringRef.current || registering || registered) return;
    registeringRef.current = true;
    setRegistering(true);
    setError('');
    setShowTeamConfirm(false);
    setShowIndividualConfirm(false);

    try {
      const payload = { eventId: event.id };
      if (event.format === 'TEAM') {
        if (!myTeam) { setError('Create or join a team first'); return; }
        payload.teamId = myTeam.id;
      }
      await registrationsApi.register(payload);
      setRegistered(true);
      setRegStatus('REGISTERED');
      success(`Registered for ${event.name}`);
    } catch (e) {
      const msg = e.response?.data?.error?.message || 'Registration failed';
      setError(msg);
      if (!msg.toLowerCase().includes('already registered')) {
        toastError(msg);
      }
    } finally {
      setRegistering(false);
      registeringRef.current = false;
    }
  }

  if (loading) return <div className="skeleton h-96" />;
  if (!event) return <div className="card p-8 text-center"><p className="text-muted">Event not found.</p></div>;

  const isTeamEvent = event.format === 'TEAM';
  const canRegister = !isTeamEvent || !!myTeam;
  const isCancelled = regStatus === 'CANCELLED';

  // Hackathon (DAY5) registration is permanently closed
  const isHackathonClosed = event.day === 'DAY5';

  // Button label logic
  const btnLabel = () => {
    if (isHackathonClosed || !event.isOpen) return 'Registration Closed';
    if (registering) return 'Registering...';
    if (registered && regStatus === 'WAITLISTED') return 'Waitlisted';
    if (registered)  return 'Registered ✓';
    if (isCancelled) return 'Re-register';
    if (capacity?.isFull) return 'Join Waitlist';
    return 'Register';
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Link to="/events" className="text-xs text-purple-2 hover:text-muted uppercase tracking-widest">← Back to Events</Link>

      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 sm:gap-6 items-start">
        {/* Poster */}
        <div className="border border-border-accent bg-surface overflow-hidden">
          {event.posterUrl
            ? <img src={event.posterUrl} alt={event.name} className="w-full h-full object-cover" />
            : <div className="h-48 sm:h-64 flex items-center justify-center"><span className="font-pixel text-xs text-muted">{event.day}</span></div>
          }
        </div>

        {/* Details */}
        <div className="flex flex-col gap-5">
          <div>
            <span className="badge-purple text-xs">{event.day}</span>
            <h1 className="glow-title mt-2 text-2xl md:text-4xl">{event.name}</h1>
            <p className="text-muted text-sm mt-2 leading-relaxed">{event.description}</p>
          </div>

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {[
              ['Date', new Date(event.date).toLocaleDateString('en-IN')],
              ['Venue', event.venue],
              ['Participation', event.format],
              ['Capacity', event.capacity],
              ...(event.teamMinSize ? [['Team Size', `${event.teamMinSize}–${event.teamMaxSize}`]] : []),
            ].map(([k, v]) => (
              <div key={k} className="card p-2 sm:p-3">
                <p className="text-xs text-purple-2 uppercase tracking-widest truncate">{k}</p>
                <p className="font-pixel text-xs mt-1 truncate">{v}</p>
              </div>
            ))}
          </div>

          {/* Rules */}
          {event.rules?.length > 0 && (
            <div className="card flex flex-col gap-3">
              <h3>Rules</h3>
              {event.rules.map((section) => (
                <div key={section.title} className="border border-border p-3 flex flex-col gap-2">
                  <p className="text-purple-2 text-xs font-bold uppercase tracking-widest">{section.title}</p>
                  <ul className="list-disc list-inside text-muted text-xs space-y-1">
                    {section.items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              ))}
              <label className="flex items-start gap-3 text-sm cursor-pointer mt-1">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 accent-purple" />
                <span>I have read and agree to the rules.</span>
              </label>
            </div>
          )}

          {/* Prize Pool */}
          {(event.day === 'DAY5' || event.day === 'DAY4' || event.day === 'DAY3') && (
            <div className="card flex flex-col gap-3">
              <h3>Prize Pool</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="border border-yellow-600/50 bg-yellow-900/10 p-3">
                  <p className="font-pixel text-sm text-yellow-400">{event.day === 'DAY5' ? '5,000' : '3,000'}</p>
                  <p className="text-xs text-muted mt-1">1st Place</p>
                </div>
                <div className="border border-gray-500/50 bg-gray-900/10 p-3">
                  <p className="font-pixel text-sm text-gray-300">{event.day === 'DAY5' ? '3,000' : '2,000'}</p>
                  <p className="text-xs text-muted mt-1">2nd Place</p>
                </div>
                <div className="border border-amber-800/50 bg-amber-900/10 p-3">
                  <p className="font-pixel text-sm text-amber-600">{event.day === 'DAY5' ? '2,000' : '1,000'}</p>
                  <p className="text-xs text-muted mt-1">3rd Place</p>
                </div>
              </div>
              <p className="text-xs text-muted">All amounts in INR (cash prize).</p>
            </div>
          )}

          {/* Hackathon — Problem Statement Notice */}
          {event.day === 'DAY5' && (
            <div className="card flex flex-col gap-2">
              <h3>Problem Statement</h3>
              <p className="text-xs text-muted leading-relaxed">
                The problem statement will be provided on-spot at the start of the hackathon. Teams will receive the challenge brief upon check-in. No prior preparation material will be shared.
              </p>
            </div>
          )}

          {/* Team section */}
          {user && isTeamEvent && (
            <div className="card flex flex-col gap-3">
              <p className="text-xs text-purple-2 uppercase tracking-widest font-pixel">Team</p>

              {myTeam ? (
                <div className="flex flex-col gap-2">
                  <p className="font-pixel text-xs">{myTeam.name}</p>
                  {myTeam.members?.map((m) => {
                    const uid = m.user?.id || m.userId;
                    return (
                      <p key={uid} className="text-xs text-muted">
                        {m.user?.profile?.fullName || m.user?.htpId || m.user?.email}
                        {myTeam.leaderId === uid && <span className="ml-2 badge-purple text-xs">Leader</span>}
                      </p>
                    );
                  })}
                  {/* Invite code only for leader */}
                  {myTeam.leaderId === user?.id && !myTeam.isLocked && (
                    <InviteCopyBox code={myTeam.inviteCode} />
                  )}
                  {myTeam.isLocked && (
                    <p className="text-xs text-yellow-400">Invites locked (team registered or full)</p>
                  )}
                  {teamMsg && <p className="text-xs text-green-400">{teamMsg}</p>}
                </div>
              ) : (
                <>
                  {!teamMode && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button type="button" onClick={() => { setTeamMode('create'); setTeamMsg(''); }} className="btn-secondary text-xs px-3 py-2 w-full sm:w-auto">
                        + Create Team
                      </button>
                      <button type="button" onClick={() => { setTeamMode('join'); setTeamMsg(''); }} className="btn-secondary text-xs px-3 py-2 w-full sm:w-auto">
                        Join with Code
                      </button>
                    </div>
                  )}

                  {teamMode === 'create' && (
                    <div className="flex flex-col gap-2">
                      <input className="input text-sm" placeholder="Team name" value={teamName}
                        onChange={(e) => setTeamName(e.target.value)} maxLength={60} autoFocus />
                      <div className="flex gap-2">
                        <button type="button" onClick={handleCreateTeam} disabled={teamLoading || !teamName.trim()} className="btn-primary text-xs px-3 py-2">
                          {teamLoading ? '...' : 'Create'}
                        </button>
                        <button type="button" onClick={() => setTeamMode(null)} className="btn-secondary text-xs px-3 py-2">Cancel</button>
                      </div>
                    </div>
                  )}

                  {teamMode === 'join' && (
                    <div className="flex flex-col gap-2">
                      <input className="input text-sm font-mono" placeholder="Invite code" value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)} autoFocus />
                      <div className="flex gap-2">
                        <button type="button" onClick={handleJoinTeam} disabled={teamLoading || !inviteCode.trim()} className="btn-primary text-xs px-3 py-2">
                          {teamLoading ? '...' : 'Join'}
                        </button>
                        <button type="button" onClick={() => setTeamMode(null)} className="btn-secondary text-xs px-3 py-2">Cancel</button>
                      </div>
                    </div>
                  )}

                  {teamMsg && (
                    <p className={`text-xs ${teamMsg.includes('ailed') || teamMsg.includes('lready') || teamMsg.includes('nvalid') ? 'text-red-400' : 'text-green-400'}`}>
                      {teamMsg}
                    </p>
                  )}
                  <p className="text-xs text-yellow-400">Create or join a team before registering.</p>
                </>
              )}
            </div>
          )}

          {/* Policy note */}
          <div className="border border-border-accent p-3 bg-[rgba(28,20,46,0.75)]">
            <p className="text-xs text-purple-2">Note: No Registration fees are Collected. Venue may change.</p>
          </div>

          {/* Capacity — RSVP-aware display (admin/ops only) */}
          {user && ['SUPER_ADMIN', 'ADMIN', 'OWASPHTP26'].includes(user.role) && (() => {
            const confirmed = capacity?.confirmed ?? event.confirmedCount ?? 0;
            const waitlisted = capacity?.waitlisted ?? 0;
            const totalRegistered = capacity?.totalRegistered ?? confirmed;
            const cap = capacity?.capacity ?? event.capacity;
            const remaining = Math.max(0, cap - confirmed);
            const pct = Math.min(100, Math.round((confirmed / cap) * 100));
            const barColor = confirmed >= cap ? 'bg-yellow-400' : remaining <= Math.ceil(cap * 0.1) ? 'bg-yellow-400' : 'bg-green-500';

            return (
              <div className="border border-border-accent p-3 sm:p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted uppercase tracking-widest">Capacity</p>
                  <span className="text-xs text-green-400">Open</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="border border-border-accent p-2">
                    <p className="font-pixel text-sm text-purple">{totalRegistered}</p>
                    <p className="text-xs text-muted">Registered</p>
                  </div>
                  <div className="border border-border-accent p-2">
                    <p className="font-pixel text-sm text-green-400">{confirmed}</p>
                    <p className="text-xs text-muted">Confirmed</p>
                  </div>
                  {waitlisted > 0 && (
                    <div className="border border-border-accent p-2">
                      <p className="font-pixel text-sm text-yellow-400">{waitlisted}</p>
                      <p className="text-xs text-muted">Waitlisted</p>
                    </div>
                  )}
                  <div className="border border-border-accent p-2">
                    <p className="font-pixel text-sm">{cap}</p>
                    <p className="text-xs text-muted">Capacity</p>
                  </div>
                </div>
                <div className="w-full bg-surface h-1.5 rounded-sm overflow-hidden">
                  <div className={`h-1.5 transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                {confirmed < cap
                  ? <p className="text-xs text-muted">{remaining} confirmed slot{remaining !== 1 ? 's' : ''} remaining</p>
                  : <p className="text-xs text-yellow-400">Capacity reached — new registrations will be waitlisted</p>
                }
              </div>
            );
          })()}

          {/* Individual Registration Confirmation Modal */}
          {showIndividualConfirm && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setShowIndividualConfirm(false)}>
              <div
                className="w-full max-w-sm border border-purple bg-[#0a0714] p-5 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
                style={{ boxShadow: '0 0 40px rgba(111,53,255,0.2)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="font-pixel text-purple-2 text-xs uppercase tracking-widest text-center">Confirm Registration</h2>

                {/* Event info */}
                <div className="border border-border-accent p-3 flex flex-col gap-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Event</span>
                    <span className="text-text">{event.name}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Date</span>
                    <span className="text-text">{new Date(event.date).toLocaleDateString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Venue</span>
                    <span className="text-text">{event.venue}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Participation</span>
                    <span className="text-text">{event.format}</span>
                  </div>
                </div>

                {/* Participant */}
                <div className="border border-border-accent p-2 flex items-center gap-2 text-xs">
                  <span className="text-green-400">+</span>
                  <span className="text-text flex-1">{user?.profile?.fullName || user?.email}</span>
                  <span className="text-muted font-mono">{user?.htpId}</span>
                </div>

                {/* Notice */}
                <div className="border-l-2 border-purple/60 pl-3">
                  <p className="text-xs text-muted leading-relaxed">
                    Present your QR at the registration desk on the day of the event. Attendance is confirmed upon physical verification.
                  </p>
                </div>

                <p className="text-xs text-purple-2 text-center">Your registration will be confirmed. A confirmation email will be sent to you.</p>
                <p className="text-xs text-muted text-center">Check your spam/junk folder if you don't receive the confirmation email.</p>

                {/* Rules agreement */}
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={rulesAgreed} onChange={(e) => setRulesAgreed(e.target.checked)} className="mt-0.5 accent-purple" />
                  <span className="text-xs text-muted leading-relaxed">
                    I have read and agree to the <a href="/rules" target="_blank" rel="noopener noreferrer" className="text-purple-2 underline">Rules & Regulations</a>
                  </span>
                </label>

                {/* Actions */}
                <div className="flex gap-3">
                  <button type="button" onClick={() => { setShowIndividualConfirm(false); setRulesAgreed(false); }} className="btn-secondary text-xs py-3 flex-1">
                    Cancel
                  </button>
                  <button type="button" onClick={handleRegister} disabled={registering || !rulesAgreed} className="btn-primary text-xs py-3 flex-1">
                    {registering ? 'Verifying...' : 'Confirm'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Team Registration Confirmation Modal */}
          {showTeamConfirm && myTeam && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setShowTeamConfirm(false)}>
              <div
                className="w-full max-w-sm border border-purple bg-[#0a0714] p-5 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
                style={{ boxShadow: '0 0 40px rgba(111,53,255,0.2)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="font-pixel text-purple-2 text-xs uppercase tracking-widest text-center">Confirm Team Registration</h2>

                {/* Event + Team info */}
                <div className="border border-border-accent p-3 flex flex-col gap-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Event</span>
                    <span className="text-text">{event.name}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Team</span>
                    <span className="text-purple-2">{myTeam.name}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Size</span>
                    <span className="text-text">{myTeam.members?.length} / {event.teamMaxSize || '?'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Participation</span>
                    <span className="text-text">{event.format}</span>
                  </div>
                </div>

                {/* Team members */}
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-muted uppercase tracking-widest">Team Members</p>
                  {myTeam.members?.map((m) => {
                    const uid = m.user?.id || m.userId;
                    return (
                      <div key={uid} className="flex items-center gap-2 text-xs border border-border-accent p-2">
                        <span className="text-green-400">+</span>
                        <span className="text-text flex-1 truncate">{m.user?.profile?.fullName || m.user?.htpId || m.user?.email}</span>
                        {myTeam.leaderId === uid && <span className="badge-purple text-xs shrink-0">Leader</span>}
                      </div>
                    );
                  })}
                </div>

                {/* Validation warnings */}
                {myTeam.members?.length < (event.teamMinSize || 1) && (
                  <p className="text-xs text-yellow-400 border border-yellow-800/40 p-2 bg-yellow-900/10">
                    Team below minimum size ({event.teamMinSize} required)
                  </p>
                )}

                {/* Operational notice */}
                <div className="border-l-2 border-purple/60 pl-3">
                  <p className="text-xs text-muted leading-relaxed">
                    Show this QR at the registration desk on the day of the event. Each member's attendance is confirmed individually.
                  </p>
                </div>

                {/* Status notice */}
                <p className="text-xs text-purple-2 text-center">Your registration will be confirmed. A confirmation email will be sent to you.</p>

                {/* Rules agreement */}
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={rulesAgreed} onChange={(e) => setRulesAgreed(e.target.checked)} className="mt-0.5 accent-purple" />
                  <span className="text-xs text-muted leading-relaxed">
                    I have read and agree to the <a href="/rules" target="_blank" rel="noopener noreferrer" className="text-purple-2 underline">Rules & Regulations</a>
                  </span>
                </label>

                {/* Actions */}
                <div className="flex gap-3">
                  <button
                    onClick={() => { setShowTeamConfirm(false); setRulesAgreed(false); }}
                    className="btn-secondary text-xs py-3 flex-1"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRegister}
                    disabled={registering || !rulesAgreed || myTeam.members?.length < (event.teamMinSize || 1)}
                    className="btn-primary text-xs py-3 flex-1"
                  >
                    {registering ? 'Verifying...' : 'Confirm'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Hackathon consent notice - show download link on event page */}
          {event?.consentRequired && (
            <div className="border border-yellow-800 bg-[rgba(60,50,0,0.1)] p-3 flex flex-col gap-2">
              <p className="font-pixel text-xs text-yellow-400">Consent Form Required</p>
              <p className="text-xs text-muted">This event requires a signed Parent/Guardian consent form from all team members. Download the form now and get it signed before RSVP.</p>
              {event.consentTemplateUrl && (
                <a href={`${import.meta.env.VITE_API_URL}/hackathon/template/${event.id}`}
                  className="btn-secondary text-xs px-3 py-2 text-center w-fit">
                  Download Consent Form
                </a>
              )}
            </div>
          )}

          {/* Register button */}
          {error && !registered && <p className="text-red-400 text-xs">{error}</p>}

          {user && user.profile?.userType === 'PROFESSIONAL' && event.day !== 'DAY1' ? (
            <p className="text-xs text-yellow-400 border border-yellow-800/50 bg-yellow-900/10 p-3">
              This event is only open to students. Professional participants can register for Expert Talk.
            </p>
          ) : user ? (
            <button
              onClick={handleRegister}
              disabled={
                isHackathonClosed ||
                !event.isOpen ||
                registering ||
                registered ||
                !canRegister ||
                capacity?.isPaused ||
                (event.rules?.length > 0 && !agreed)
              }
              className={`text-xs w-full sm:w-auto ${registered ? 'btn-secondary opacity-75 cursor-default' : (!event.isOpen || isHackathonClosed) ? 'btn-secondary opacity-60 cursor-not-allowed' : capacity?.isFull ? 'btn-secondary border-yellow-700 text-yellow-400 hover:bg-yellow-900/20' : 'btn-primary'}`}
            >
              {btnLabel()}
            </button>
          ) : (
            <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`} className="btn-primary text-xs w-full sm:w-auto text-center">
              Login to Register
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
