import { useState } from 'react';
import { Link } from 'react-router-dom';
import { superAdminApi } from '../../api/index.js';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';

const CONFIRM_PHRASE = 'HACK THE PLANET';

const RESET_TYPES = [
  {
    id: 'PARTICIPANT_RESET',
    title: 'Participant Reset',
    description: 'Remove all participant accounts, profiles, registrations, teams, attendance records, QR tokens, replacements, certificates, RSVP logs, and email logs for participants.',
    preserves: 'ADMIN users, OWASPHTP26 users, Event definitions, Uploaded assets',
    deletes: 'Participant users, Profiles, Sessions, Registrations, Teams, Team members, Team invites, Attendance, QR tokens, Replacements, Certificates, RSVP logs, Email logs, Related audit logs',
  },
  {
    id: 'OPERATIONAL_RESET',
    title: 'Operational Reset',
    description: 'Remove attendance records, incidents, QR scan history, and ops-related audit logs. Preserves all participant data, registrations, and teams.',
    preserves: 'All users, Registrations, Teams, QR tokens, Certificates, RSVP logs, Event definitions',
    deletes: 'Attendance records, Incidents, Ops-related audit logs, Redis scan cache',
  },
  {
    id: 'FULL_EVENT_RESET',
    title: 'Full Event Reset',
    description: 'Remove ALL participant data and operational data. This is a complete pre-launch flush of the platform.',
    preserves: 'ADMIN users, OWASPHTP26 users, Event definitions, Uploaded assets',
    deletes: 'ALL participant users, Profiles, Sessions, Registrations, Teams, Team members, Team invites, Attendance, QR tokens, Replacements, Certificates, RSVP logs, Email logs, Incidents, Related audit logs, All Redis cache',
  },
  {
    id: 'NOTIFICATION_RESET',
    title: 'Notification Reset',
    description: 'Clear all notifications (operational + participant). Does not affect any other data.',
    preserves: 'All users, Registrations, Teams, Attendance, Events, Everything else',
    deletes: 'All notifications (operational alerts, participant notifications, system events)',
  },
];

export default function AdminReset() {
  const { user } = useAuthStore();
  const { addToast } = useToast();
  const [selectedType, setSelectedType] = useState(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const phraseMatches = confirmInput === CONFIRM_PHRASE;

  async function handleExecute() {
    if (!selectedType || !phraseMatches) return;

    setLoading(true);
    try {
      let res;
      if (selectedType.id === 'NOTIFICATION_RESET') {
        res = await superAdminApi.resetNotifications({ confirmPhrase: confirmInput });
      } else {
        res = await superAdminApi.reset({ type: selectedType.id, confirmPhrase: confirmInput });
      }
      setResult(res.data.data);
      addToast('Reset executed successfully', 'success');
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Reset failed';
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setSelectedType(null);
    setConfirmInput('');
    setResult(null);
  }

  return (
    <div className="flex flex-col gap-8">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      {/* Header */}
      <section className="card relative overflow-hidden p-6 border-red-800 scanline">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <p className="kicker text-red-400">Danger Zone</p>
        <h1 className="font-pixel text-2xl text-red-400 mt-2">Platform Reset</h1>
        <p className="text-xs text-muted mt-2">
          Pre-launch database flush. These operations are irreversible. Only ADMIN users can execute resets.
        </p>
      </section>

      {/* Reset Type Cards */}
      <div className="grid gap-4">
        {RESET_TYPES.map((type) => (
          <div
            key={type.id}
            className="card border-red-800/50 hover:border-red-600 transition-colors cursor-pointer p-5"
            onClick={() => { setSelectedType(type); setConfirmInput(''); setResult(null); }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h3 className="font-pixel text-xs text-red-400">{type.title}</h3>
                <p className="text-xs text-muted mt-2">{type.description}</p>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-green-400 font-pixel mb-1">PRESERVES:</p>
                    <p className="text-xs text-muted">{type.preserves}</p>
                  </div>
                  <div>
                    <p className="text-xs text-red-400 font-pixel mb-1">DELETES:</p>
                    <p className="text-xs text-muted">{type.deletes}</p>
                  </div>
                </div>
              </div>
              <span className="font-pixel text-xs text-red-600 shrink-0">[EXECUTE]</span>
            </div>
          </div>
        ))}
      </div>

      {/* Confirmation Modal */}
      {selectedType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="card border-red-800 w-full max-w-lg p-6 flex flex-col gap-5">
            {result ? (
              /* Success Screen */
              <>
                <div>
                  <p className="font-pixel text-xs text-green-400">RESET COMPLETE</p>
                  <h2 className="font-pixel text-sm text-foreground mt-2">{selectedType.title}</h2>
                </div>

                <div className="bg-surface border border-border rounded p-4">
                  <p className="font-pixel text-xs text-muted mb-3">DELETION COUNTS:</p>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(result.counts).map(([key, val]) => (
                      <div key={key} className="flex justify-between text-xs">
                        <span className="text-muted">{key}</span>
                        <span className="text-red-400 font-pixel">{val}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-xs text-muted">
                  <p>Executed at: {new Date(result.executedAt).toLocaleString()}</p>
                  <p>Executed by: {user?.htpId || result.executedBy}</p>
                </div>

                <button
                  onClick={handleClose}
                  className="btn-primary w-full mt-2"
                >
                  Close
                </button>
              </>
            ) : (
              /* Confirmation Form */
              <>
                <div>
                  <p className="font-pixel text-xs text-red-400">CONFIRM RESET</p>
                  <h2 className="font-pixel text-sm text-foreground mt-2">{selectedType.title}</h2>
                </div>

                <div className="bg-red-900/10 border border-red-800/50 rounded p-4">
                  <p className="text-xs text-red-300 font-pixel mb-2">WARNING: THIS ACTION IS IRREVERSIBLE</p>
                  <p className="text-xs text-muted">
                    This will permanently delete the following data:
                  </p>
                  <p className="text-xs text-red-400 mt-1">{selectedType.deletes}</p>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs text-muted">
                    Enter confirmation code to proceed:
                  </label>
                  <input
                    type="password"
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value.toUpperCase())}
                    placeholder="••••••••••••••••"
                    className="input border-red-800/50 focus:border-red-600 bg-surface text-foreground tracking-widest"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={loading}
                  />
                  {confirmInput.length > 0 && !phraseMatches && (
                    <p className="text-xs text-red-500">Phrase does not match</p>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={handleClose}
                    className="btn-secondary flex-1"
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleExecute}
                    disabled={!phraseMatches || loading}
                    className="flex-1 py-2 px-4 rounded font-pixel text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-red-700 hover:bg-red-600 text-white border border-red-600"
                  >
                    {loading ? 'Executing...' : 'Execute Reset'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
