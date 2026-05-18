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
              if (existing.status === 'CONFIRMED') setRegistered(true);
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

  async function handleRegister() {
    // Hard guard — prevent any duplicate calls
    if (registeringRef.current || registering || registered) return;
    registeringRef.current = true;
    setRegistering(true);
    setError('');

    try {
      const payload = { eventId: event.id };
      if (event.format === 'TEAM') {
        if (!myTeam) { setError('Create or join a team first'); return; }
        payload.teamId = myTeam.id;
      }
      await registrationsApi.register(payload);
      setRegistered(true);
      setRegStatus('CONFIRMED');
      success(`Registered for ${event.name}`);
    } catch (e) {
      const msg = e.response?.data?.error?.message || 'Registration failed';
      setError(msg);
      // Only show toast for non-spam errors — don't toast if already registered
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

  // Button label logic
  const btnLabel = () => {
    if (registering) return 'Registering...';
    if (registered)  return `✓ Registered for ${event.name}`;
    if (capacity?.isFull) return 'Registration Closed';
    if (isCancelled) return `Re-register for ${event.name}`;
    return `Register for ${event.name}`;
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Link to="/events" className="text-xs text-purple-2 hover:text-muted uppercase tracking-widest">← Back to Events</Link>

      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 sm:gap-6 items-start">
        {/* Poster */}
        <div className="border border-border-accent bg-surface overflow-hidden">
          {event.posterUrl
            ? <img src={event.posterUrl} alt={event.name} className="w-full object-contain max-h-[400px] sm:max-h-[500px]" />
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
              ['Format', event.format],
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
                    <p className="text-xs text-yellow-400">Invite code locked — team registered or full</p>
                  )}
                  {teamMsg && <p className="text-xs text-green-400">{teamMsg}</p>}
                </div>
              ) : (
                <>
                  {!teamMode && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button onClick={() => { setTeamMode('create'); setTeamMsg(''); }} className="btn-secondary text-xs px-3 py-2 w-full sm:w-auto">
                        + Create Team
                      </button>
                      <button onClick={() => { setTeamMode('join'); setTeamMsg(''); }} className="btn-secondary text-xs px-3 py-2 w-full sm:w-auto">
                        Join with Code
                      </button>
                    </div>
                  )}

                  {teamMode === 'create' && (
                    <div className="flex flex-col gap-2">
                      <input className="input text-sm" placeholder="Team name" value={teamName}
                        onChange={(e) => setTeamName(e.target.value)} maxLength={60} autoFocus />
                      <div className="flex gap-2">
                        <button onClick={handleCreateTeam} disabled={teamLoading || !teamName.trim()} className="btn-primary text-xs px-3 py-2">
                          {teamLoading ? '...' : 'Create'}
                        </button>
                        <button onClick={() => setTeamMode(null)} className="btn-secondary text-xs px-3 py-2">Cancel</button>
                      </div>
                    </div>
                  )}

                  {teamMode === 'join' && (
                    <div className="flex flex-col gap-2">
                      <input className="input text-sm font-mono" placeholder="Invite code" value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)} autoFocus />
                      <div className="flex gap-2">
                        <button onClick={handleJoinTeam} disabled={teamLoading || !inviteCode.trim()} className="btn-primary text-xs px-3 py-2">
                          {teamLoading ? '...' : 'Join'}
                        </button>
                        <button onClick={() => setTeamMode(null)} className="btn-secondary text-xs px-3 py-2">Cancel</button>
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

          {/* Capacity */}
          {(() => {
            const confirmed = capacity?.confirmed ?? event.confirmedCount ?? 0;
            const cap       = capacity?.capacity  ?? event.capacity;
            const remaining = Math.max(0, cap - confirmed);
            const isFull    = confirmed >= cap;
            const isLimited = !isFull && remaining <= Math.ceil(cap * 0.1);
            const pct       = Math.min(100, Math.round((confirmed / cap) * 100));
            const barColor  = isFull ? 'bg-red-500' : isLimited ? 'bg-yellow-400' : 'bg-green-500';
            const borderCls = isFull ? 'border-red-700' : isLimited ? 'border-yellow-600' : 'border-green-700';
            const statusText = isFull ? 'REGISTRATION CLOSED' : isLimited ? 'FEW SLOTS REMAINING' : '✓ REGISTRATION OPEN';
            const statusCls  = isFull ? 'text-red-400' : isLimited ? 'text-yellow-400' : 'text-green-400';
            const availText  = isFull ? null : confirmed === 0 ? 'No registrations yet' : `${remaining} slot${remaining !== 1 ? 's' : ''} remaining`;

            return (
              <div className={`border p-4 flex flex-col gap-3 ${borderCls}`}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex flex-col gap-1">
                    <p className="text-xs text-purple-2 uppercase tracking-widest">Capacity</p>
                    <p className="font-pixel text-xl mt-0.5">({confirmed} / {cap})</p>
                  </div>
                  <span className={`font-pixel text-xs ${statusCls} text-right`}>{statusText}</span>
                </div>
                <div className="cap-bar-bg">
                  <div className={`cap-bar-fill ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                {availText && (
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted">Availability</p>
                    <p className={`text-xs font-pixel ${statusCls}`}>{availText}</p>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <p className="text-xs text-muted">Registration Status</p>
                  <span className={`font-pixel text-xs ${statusCls}`}>{statusText}</span>
                </div>
                {isFull && (
                  <div className="border border-purple bg-[rgba(111,53,255,0.08)] p-2 text-center">
                    <p className="font-pixel text-xs text-purple-2">Waitlist: Available</p>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Register button */}
          {error && !registered && <p className="text-red-400 text-xs">{error}</p>}

          {user ? (
            <button
              onClick={handleRegister}
              disabled={
                registering ||
                registered ||
                !canRegister ||
                capacity?.isFull ||
                (event.rules?.length > 0 && !agreed)
              }
              className={`text-xs w-full sm:w-auto ${registered ? 'btn-secondary opacity-75 cursor-default' : 'btn-primary'}`}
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
