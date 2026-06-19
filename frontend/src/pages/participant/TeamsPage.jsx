import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { teamsApi, eventsApi, registrationsApi } from '../../api/index.js';
import api from '../../api/client.js';
import { useAuthStore } from '../../store/authStore.js';
import { useParticipantStore } from '../../store/participantStore.js';
import { useToast } from '../../hooks/useToast.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

// --- Team name validation (mirrors backend) ---
const BANNED = [
  'drop','select','insert','delete','update','truncate','exec','union',
  'script','alert','onerror','onload','javascript','eval','iframe','documentcookie',
  'fuck','shit','bitch','bastard','cunt','dick','cock','pussy','whore',
  'slut','asshole','motherfucker','bullshit','dumbass',
  'nigger','nigga','faggot','retard',
  'testicles','sisterfucker','blabbermouth','alcoholic','idiot','pimp',
  'prostitute','donkey','nipple','nipples','boobs','druggie',
  'pubic','penis','vagina','arse','excrete','faeces','piss','masturbate',
  'nazi','isis','jihad','terrorist','hitler','kkk',
  'tvk','dmk','admk','aiadmk','bjp','congress','ntk','rss','hindutva','communist',
  'thalapathy','vijay','modi','stalin','seeman','annamalai','rahulgandhi','tmc','inc','elipandi',
  'porn','sex','rape','kill','murder',
  'aad','aand','bahenchod','behenchod','bhenchod','bhenchodd','bhosdike','bhonsdike','bsdk',
  'bakchod','bakchodd','bakchodi','bevda','bewda','bevakoof','bewakoof','bevkoof','bewkoof',
  'bhadua','bhaduaa','bhadva','bhadvaa','bhadwa','bhadwaa',
  'bhosada','bhosda','bhosdaa','bhosdiki','bhosdiwala','bhosdiwale',
  'bhosadchod','bhosadchodal','babbe','babbey','bube','bubey','bur','burr','buurr','buur',
  'charsi','chooche','choochi','chuchi','chhod','chod','chodd',
  'chudne','chudney','chudwa','chudwaa','chudwane','chudwaane',
  'choot','chut','chute','chutia','chutiya','chutiye','chuttad','chutad',
  'dalaal','dalal','dalle','dalley','fattu','gadha','gadhe','gadhalund',
  'gaand','gand','gandu','gandfat','gandfut','gandiya','gandiye',
  'goo','gu','gote','gotey','gotte','hag','haggu','hagne','hagney','harami',
  'haramjada','haraamjaada','haramzyada','haraamzyaada',
  'haraamzaade','haraamjaade','haraamkhor','haramkhor',
  'jhat','jhaat','jhaatu','jhatu','kutta','kutte','kuttey','kutia','kutiya','kuttiya','kutti',
  'landi','landy','laude','laudey','laura','lora','lauda',
  'ling','loda','lode','lund','launda','lounde','laundey',
  'laundi','loundi','laundiya','loundiya','lulli',
  'maar','maro','marunga','madarchod','madarchodd','madarchood','madarchoot','madarchut',
  'mamme','mammey','moot','mut','mootne','mutne','mooth','muth',
  'nunni','nunnu','paaji','paji','pesaab','pesab','peshaab','peshab',
  'pilla','pillay','pille','pilley','pisaab','pisab','pkmkb','porkistan',
  'raand','rand','randi','randy','suar','tatte','tatti','tatty','ullu',
];
const RESERVED = ['admin','administrator','system','root','official','moderator','support','organizer','management'];
const ALLOWED_RE = /^[a-zA-Z0-9 '_\-.]+$/;
function normalizeLeet(t) {
  return t.toLowerCase().replace(/4/g,'a').replace(/@/g,'a').replace(/3/g,'e')
    .replace(/1/g,'i').replace(/!/g,'i').replace(/0/g,'o')
    .replace(/5/g,'s').replace(/\$/g,'s').replace(/7/g,'t').replace(/8/g,'b').replace(/9/g,'g');
}
function collapseRepeatedChars(t) { return t.replace(/(.)\1+/g,'$1'); }
function normalizeTeamName(name) {
  const s = name.replace(/[\x00-\x1F\x7F]/g,'').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7E]/g,'')
    .toLowerCase().replace(/\s+/g,' ').trim();
  return normalizeLeet(collapseRepeatedChars(s));
}
function validateTeamName(name) {
  if (!name) return 'Team name is required';
  const t = name.replace(/[\x00-\x1F\x7F]/g,'').trim();
  if (t.length < 3)  return 'Team name must be at least 3 characters';
  if (t.length > 40) return 'Team name must be at most 40 characters';
  if (!ALLOWED_RE.test(t)) return 'Only letters, numbers, spaces, apostrophes, hyphens and dots allowed';
  if (/\s{2,}/.test(t))    return 'Multiple consecutive spaces are not allowed';
  if (/(.)\1{4,}/i.test(t)) return 'Too many repeated characters';
  if (/^\d+$/.test(t))     return 'Team name cannot contain only numbers';
  const dangerous = [/<[^>]*>/,/--/,/\/\*/,/\*\//,/\bOR\b.+?=/i,/\bAND\b.+?=/i];
  for (const p of dangerous) if (p.test(t)) return 'Invalid or dangerous pattern detected';
  const norm = normalizeTeamName(t);
  const compact = norm.replace(/[\s._'-]+/g,'');
  for (const w of RESERVED) if (compact === w) return 'Reserved team name is not allowed';
  for (const w of BANNED) if (norm.includes(w) || compact.includes(w)) return 'Team name contains prohibited content';
  return null;
}

// --- Single team card ---
function TeamCard({ team, userId, onDisband, onLeave, onRemove, onInvite, onRename }) {
  const isLeader = team.leaderId === userId;
  const [copied, setCopied]           = useState(false);
  const [renaming, setRenaming]       = useState(false);
  const [newName, setNewName]         = useState(team.name);
  const [inviteHtpId, setInviteHtpId] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const { success, error: toastError } = useToast();

  function copyCode() {
    navigator.clipboard.writeText(team.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleInvite() {
    if (!inviteHtpId.trim()) return;
    setInviteLoading(true);
    try {
      await onInvite(team.id, inviteHtpId.trim().toUpperCase());
      setInviteHtpId('');
      success('Invite sent');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to send invite');
    } finally {
      setInviteLoading(false);
    }
  }

  return (
    <div className="card flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        {renaming ? (
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <input className="input text-sm flex-1" value={newName} onChange={e => setNewName(e.target.value)} maxLength={40} autoFocus
              onKeyDown={e => { if (e.key === 'Enter') { onRename(team.id, newName.trim()); setRenaming(false); } if (e.key === 'Escape') setRenaming(false); }} />
            <button type="button" onClick={() => { onRename(team.id, newName.trim()); setRenaming(false); }} className="text-xs text-green-400">✓</button>
            <button type="button" onClick={() => { setRenaming(false); setNewName(team.name); }} className="text-xs text-muted">✕</button>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <p className="font-pixel text-xs truncate">{team.name}</p>
            {isLeader && !team.isLocked && (
              <button type="button" onClick={() => setRenaming(true)} className="text-xs text-muted hover:text-purple-2" title="Rename team">✎</button>
            )}
          </div>
        )}
        <span className="badge text-xs shrink-0">{team.event?.name || team.event?.day}</span>
      </div>

      {/* Invite code — leader only, not locked */}
      {isLeader && !team.isLocked && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Invite Code</p>
          <div className="flex items-center gap-0 border border-border-accent overflow-hidden">
            <span className="flex-1 font-mono text-xs text-purple-2 bg-bg px-3 py-2 select-all truncate">{team.inviteCode}</span>
            <button type="button" onClick={copyCode} className={`px-3 py-2 text-xs font-pixel border-l border-border-accent transition-colors ${copied ? 'bg-green-900 text-green-400' : 'bg-surface text-muted hover:text-text'}`}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
      {team.isLocked && (
        <p className="text-xs text-yellow-400">Invite code locked - team registered or full</p>
      )}

      {/* Members */}
      <div className="flex flex-col gap-1.5">
        <p className="text-xs text-purple-2 uppercase tracking-widest">
          Members ({team.members?.length}/{team.event?.teamMaxSize || '?'})
        </p>
        {team.members?.map((m) => {
          const uid = m.user?.id || m.userId;
          return (
            <div key={uid} className="flex items-center justify-between text-xs gap-2">
              <span className="text-muted flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                <span className="truncate">{m.user?.profile?.fullName || m.user?.email || uid}</span>
                {m.user?.htpId && <span className="text-border-accent font-mono truncate">{m.user.htpId}</span>}
                {team.leaderId === uid && <span className="badge-purple text-xs shrink-0">Leader</span>}
              </span>
              {isLeader && uid !== userId && (
                <button type="button" onClick={() => onRemove(team.id, uid)} className="text-red-400 text-xs hover:text-red-300 shrink-0">Remove</button>
              )}
            </div>
          );
        })}
      </div>

      {/* Invite by HTP-ID — leader only, not locked, not full */}
      {isLeader && !team.isLocked && (team.members?.length || 0) < (team.event?.teamMaxSize || 4) && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Invite by HTP-ID</p>
          <div className="flex gap-2">
            <input
              className="input text-sm flex-1 font-mono uppercase"
              placeholder="HTP-2026-XXXX"
              value={inviteHtpId}
              onChange={(e) => setInviteHtpId(e.target.value.toUpperCase().slice(0, 15))}
              onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
              maxLength={15}
            />
            <button type="button" onClick={handleInvite} disabled={inviteLoading || !inviteHtpId.trim()} className="btn-primary text-xs px-3 py-2">
              {inviteLoading ? '...' : 'Invite'}
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        {isLeader ? (
          <button type="button" onClick={() => onDisband(team)} className="btn-danger text-xs px-3 py-2">Disband Team</button>
        ) : (
          <button type="button" onClick={() => onLeave(team)} className="btn-danger text-xs px-3 py-2">Leave Team</button>
        )}
      </div>
    </div>
  );
}

// --- Main page ---
export default function TeamsPage() {
  const { user } = useAuthStore();
  const { refresh: refreshParticipant } = useParticipantStore();
  const { success, error: toastError, warn } = useToast();

  const [teams, setTeams]               = useState([]);
  const [loading, setLoading]           = useState(true);
  const [events, setEvents]             = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [respondingId, setRespondingId] = useState(null);

  // Confirmation modals
  const [disbandTarget, setDisbandTarget] = useState(null); // team object
  const [disbandLoading, setDisbandLoading] = useState(false);
  const [leaveTarget, setLeaveTarget]   = useState(null);   // team object
  const [leaveLoading, setLeaveLoading] = useState(false);

  const [capacities, setCapacities]     = useState({});

  // Create form
  const [createMode, setCreateMode]     = useState(false);
  const [teamName, setTeamName]         = useState('');
  const [selectedEvent, setSelectedEvent] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [nameError, setNameError]       = useState('');

  // Join form
  const [joinMode, setJoinMode]         = useState(false);
  const [inviteCode, setInviteCode]     = useState('');
  const [joinLoading, setJoinLoading]   = useState(false);

  async function load() {
    try {
      const [teamRes, eventsRes, invitesRes] = await Promise.all([
        teamsApi.mine(), eventsApi.list(), teamsApi.myInvites(),
      ]);
      // Support both old (team) and new (teams) response shapes
      const allTeams = teamRes.data.data.teams || (teamRes.data.data.team ? [teamRes.data.data.team] : []);
      setTeams(allTeams.filter(Boolean));
      setPendingInvites(invitesRes.data.data.invites);

      const teamEvents = eventsRes.data.data.events.filter((e) => e.format === 'TEAM');
      setEvents(teamEvents);
      if (teamEvents.length && !selectedEvent) setSelectedEvent(teamEvents[0].id);

      const caps = {};
      await Promise.all(teamEvents.map(async (ev) => {
        try {
          const r = await registrationsApi.capacity(ev.id);
          caps[ev.id] = r.data.data;
        } catch { /* ignore */ }
      }));
      setCapacities(caps);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function handleTeamNameChange(val) {
    setTeamName(val);
    setNameError(val.trim().length > 0 ? (validateTeamName(val) || '') : '');
  }

  async function respondInvite(inviteId, accept) {
    setRespondingId(inviteId);
    try {
      await teamsApi.respondInvite(inviteId, accept);
      await load();
      if (accept) success('Joined team');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to respond');
    } finally {
      setRespondingId(null);
    }
  }

  async function handleCreate() {
    const err = validateTeamName(teamName);
    if (err) { setNameError(err); return; }
    if (!selectedEvent) return;
    setCreateLoading(true);
    try {
      await teamsApi.create({ name: teamName.trim(), eventId: selectedEvent });
      setTeamName(''); setCreateMode(false); setNameError('');
      await load();
      refreshParticipant();
      success('Team created successfully');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to create team');
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleJoin() {
    if (!inviteCode.trim()) return;
    setJoinLoading(true);
    try {
      await teamsApi.join(inviteCode.trim());
      setInviteCode(''); setJoinMode(false);
      await load();
      refreshParticipant();
      success('Joined team successfully');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Invalid invite code');
    } finally {
      setJoinLoading(false);
    }
  }

  async function handleInvite(teamId, htpId) {
    await teamsApi.invite(teamId, htpId);
  }

  async function handleRename(teamId, newName) {
    if (!newName || newName.length < 2) { toastError('Team name too short'); return; }
    try {
      await api.patch(`/teams/${teamId}/rename`, { name: newName });
      success('Team renamed');
      await load();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to rename');
    }
  }

  async function handleRemove(teamId, userId) {
    try {
      await teamsApi.removeMember(teamId, userId);
      await load();
      success('Member removed');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to remove member');
    }
  }

  async function handleDisband() {
    if (!disbandTarget) return;
    setDisbandLoading(true);
    try {
      await teamsApi.dissolve(disbandTarget.id);
      setDisbandTarget(null);
      await load();
      refreshParticipant();
      warn('Team disbanded');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to disband team');
    } finally {
      setDisbandLoading(false);
    }
  }

  async function confirmLeave() {
    if (!leaveTarget) return;
    setLeaveLoading(true);
    try {
      await teamsApi.leave(leaveTarget.id);
      setLeaveTarget(null);
      await load();
      refreshParticipant();
      success('Left team');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to leave team');
    } finally {
      setLeaveLoading(false);
    }
  }

  if (loading) return <div className="skeleton h-64" />;

  // Events the user is NOT yet in a team for
  const teamEventIds = new Set(teams.map((t) => t.eventId || t.event?.id));
  const availableEvents = events.filter((e) => !teamEventIds.has(e.id));

  return (
    <div className="flex flex-col gap-4 sm:gap-6 max-w-lg mx-auto px-3 sm:px-4 md:px-0">
      <Link to="/dashboard" className="text-xs text-purple-2 hover:text-muted">← Dashboard</Link>
      <ConfirmModal
        open={!!disbandTarget}
        onConfirm={handleDisband}
        onCancel={() => setDisbandTarget(null)}
        title="Disband Team"
        message={disbandTarget ? `Disband "${disbandTarget.name}"? All members removed, registrations cancelled, QR tokens revoked. Cannot be undone.` : ''}
        confirmLabel="Yes, Disband"
        cancelLabel="Keep Team"
        variant="danger"
        loading={disbandLoading}
      />

      {/* Leave confirmation */}
      <ConfirmModal
        open={!!leaveTarget}
        onConfirm={confirmLeave}
        onCancel={() => setLeaveTarget(null)}
        title="Leave Team"
        message={leaveTarget ? `Are you sure you want to leave "${leaveTarget.name}"?` : ''}
        confirmLabel="Yes, Leave"
        cancelLabel="Stay"
        variant="warning"
        loading={leaveLoading}
      />

      <div>
        <p className="kicker">Teams</p>
        <h1 className="glow-title mt-1 text-2xl">My Teams</h1>
      </div>

      {/* Pending invites */}
      {pendingInvites.length > 0 && (
        <div className="card flex flex-col gap-3 border-purple">
          <p className="text-xs text-purple-2 uppercase tracking-widest font-pixel">Team Invites</p>
          {pendingInvites.map((inv) => (
            <div key={inv.id} className="border border-border-accent p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <p className="text-xs font-pixel">{inv.team.name}</p>
                <p className="text-xs text-muted">{inv.team.event?.name}</p>
                <p className="text-xs text-muted">From: {inv.sender?.profile?.fullName || inv.sender?.htpId}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => respondInvite(inv.id, true)} disabled={respondingId === inv.id} className="btn-primary text-xs px-3 py-2">
                  {respondingId === inv.id ? '...' : 'Accept'}
                </button>
                <button type="button" onClick={() => respondInvite(inv.id, false)} disabled={respondingId === inv.id} className="btn-secondary text-xs px-3 py-2">
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* All teams the user is in */}
      {teams.length > 0 && (
        <div className="flex flex-col gap-4">
          {teams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              userId={user?.id}
              onDisband={setDisbandTarget}
              onLeave={setLeaveTarget}
              onRemove={handleRemove}
              onInvite={handleInvite}
              onRename={handleRename}
            />
          ))}
        </div>
      )}

      {/* Create / Join — only shown if there are events without a team */}
      {availableEvents.length > 0 && (
        <div className="flex flex-col gap-4">
          {teams.length > 0 && (
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-border-accent" />
              <p className="text-xs text-muted uppercase tracking-widest">Other Events</p>
              <div className="flex-1 h-px bg-border-accent" />
            </div>
          )}

          {!createMode && !joinMode && (
            <div className="flex flex-col sm:flex-row gap-3">
              <button type="button" onClick={() => setCreateMode(true)} className="btn-primary text-xs px-4 py-3 w-full sm:w-auto">+ Create Team</button>
              <button type="button" onClick={() => setJoinMode(true)} className="btn-secondary text-xs px-4 py-3 w-full sm:w-auto">Join with Code</button>
            </div>
          )}

          {createMode && (
            <div className="card flex flex-col gap-3">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Create Team</p>
              <CyberSelect
                value={selectedEvent}
                onChange={(v) => setSelectedEvent(v)}
                options={
                  availableEvents.length === 0
                    ? [{ value: '', label: 'No team events available', disabled: true }]
                    : availableEvents.map((ev) => {
                        const cap = capacities[ev.id];
                        return {
                          value: ev.id,
                          label: cap ? `${ev.name} — ${cap.confirmed}/${cap.capacity}${cap.isFull ? ' FULL' : ''}` : ev.name,
                          disabled: cap?.isFull,
                        };
                      })
                }
                placeholder="Select event"
              />
              {selectedEvent && capacities[selectedEvent] && (
                <div className={`border p-2 text-xs ${capacities[selectedEvent].isFull ? 'border-red-700 text-red-400' : 'border-border-accent text-muted'}`}>
                  {capacities[selectedEvent].isFull ? 'Full — no slots available' : `${capacities[selectedEvent].remaining} slots remaining`}
                </div>
              )}
              <div className="flex flex-col gap-1">
                <input className="input text-sm" placeholder="Team name" value={teamName}
                  onChange={(e) => handleTeamNameChange(e.target.value)} maxLength={40} autoFocus />
                {nameError && <p className="text-red-400 text-xs">{nameError}</p>}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={handleCreate}
                  disabled={createLoading || !teamName.trim() || !!nameError || !selectedEvent || capacities[selectedEvent]?.isFull}
                  className="btn-primary text-xs px-3 py-2">
                  {createLoading ? '...' : 'Create'}
                </button>
                <button type="button" onClick={() => { setCreateMode(false); setNameError(''); }} className="btn-secondary text-xs px-3 py-2">Cancel</button>
              </div>
            </div>
          )}

          {joinMode && (
            <div className="card flex flex-col gap-3">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Join Team</p>
              <input className="input text-sm font-mono" placeholder="Invite code" value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)} autoFocus />
              <div className="flex gap-2">
                <button type="button" onClick={handleJoin} disabled={joinLoading || !inviteCode.trim()} className="btn-primary text-xs px-3 py-2">
                  {joinLoading ? '...' : 'Join'}
                </button>
                <button type="button" onClick={() => { setJoinMode(false); }} className="btn-secondary text-xs px-3 py-2">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {teams.length === 0 && availableEvents.length === 0 && (
        <div className="card p-6 text-center">
          <p className="text-muted text-sm">No team events available.</p>
        </div>
      )}
    </div>
  );
}
