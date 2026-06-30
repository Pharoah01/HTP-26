import { useState, useEffect, useCallback } from 'react';
import { platformApi } from '../../api/index.js';
import { refreshPlatformStatus } from '../../hooks/usePlatformStatus.js';
import { useAuthStore } from '../../store/authStore.js';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';

export default function AdminPlatformControls() {
  const { user } = useAuthStore();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Form state for messages
  const [maintenanceMsg, setMaintenanceMsg] = useState('');
  const [maintenanceEta, setMaintenanceEta] = useState('');
  const [freezeMsg, setFreezeMsg] = useState('');
  const [lockdownMsg, setLockdownMsg] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      const r = await platformApi.fullStatus();
      setStatus(r.data.data);
      if (r.data.data.maintenance?.message) setMaintenanceMsg(r.data.data.maintenance.message);
      if (r.data.data.maintenance?.eta) setMaintenanceEta(r.data.data.maintenance.eta);
      if (r.data.data.registrationFreeze?.message) setFreezeMsg(r.data.data.registrationFreeze.message);
      if (r.data.data.emergencyLockdown?.message) setLockdownMsg(r.data.data.emergencyLockdown.message);
    } catch (err) {
      // Fallback to public status endpoint if full status fails
      try {
        const r = await platformApi.status();
        setStatus(r.data.data);
        if (r.data.data.maintenance?.message) setMaintenanceMsg(r.data.data.maintenance.message);
        if (r.data.data.maintenance?.eta) setMaintenanceEta(r.data.data.maintenance.eta);
        if (r.data.data.registrationFreeze?.message) setFreezeMsg(r.data.data.registrationFreeze.message);
        if (r.data.data.emergencyLockdown?.message) setLockdownMsg(r.data.data.emergencyLockdown.message);
      } catch (e2) {
        setError(e2.response?.data?.error?.message || 'Failed to load platform status');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  const handleToggle = async (mode, currentlyEnabled) => {
    setToggling(mode);
    setError(null);
    setSuccess(null);

    try {
      const newEnabled = !currentlyEnabled;

      if (mode === 'maintenance') {
        await platformApi.toggleMaintenance({
          enabled: newEnabled,
          message: maintenanceMsg || undefined,
          eta: maintenanceEta || undefined,
        });
      } else if (mode === 'freeze') {
        await platformApi.toggleFreeze({
          enabled: newEnabled,
          message: freezeMsg || undefined,
        });
      } else if (mode === 'lockdown') {
        await platformApi.toggleLockdown({
          enabled: newEnabled,
          message: lockdownMsg || undefined,
        });
      }

      setSuccess(`${mode} ${newEnabled ? 'enabled' : 'disabled'} successfully`);
      await fetchStatus();
      await refreshPlatformStatus();
    } catch (err) {
      setError(err.response?.data?.error?.message || `Failed to toggle ${mode}`);
    } finally {
      setToggling(null);
    }
  };

  if (user?.role !== 'SUPER_ADMIN') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-red-400 font-pixel text-xs">ACCESS DENIED — SUPER_ADMIN ONLY</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <span className="font-pixel text-xs text-muted animate-pulse">LOADING PLATFORM STATUS...</span>
      </div>
    );
  }

  const maintenanceEnabled = status?.maintenance?.enabled || false;
  const freezeEnabled = status?.registrationFreeze?.enabled || false;
  const lockdownEnabled = status?.emergencyLockdown?.enabled || false;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <WriteAccessWarning />
      <h1 className="glow-title text-purple text-xl">Platform Controls</h1>
      <p className="text-muted text-xs font-pixel">SUPER_ADMIN OPERATIONAL CONTROL PANEL</p>

      {/* Status Messages */}
      {error && (
        <div className="bg-red-900/30 border border-red-500/30 rounded p-3 text-red-300 text-sm" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-900/30 border border-green-500/30 rounded p-3 text-green-300 text-sm" role="status">
          {success}
        </div>
      )}

      {/* --- Maintenance Mode --- */}
      <section className="bg-surface border border-border rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-white font-bold text-base">Maintenance Mode</h2>
            <p className="text-muted text-xs mt-1">Blocks ALL non-SUPER_ADMIN users completely</p>
          </div>
          <button
            onClick={() => handleToggle('maintenance', maintenanceEnabled)}
            disabled={toggling === 'maintenance'}
            className={`px-4 py-2 rounded font-pixel text-xs transition-colors ${
              maintenanceEnabled
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-green-700 hover:bg-green-800 text-white'
            } disabled:opacity-50`}
            aria-label={maintenanceEnabled ? 'Disable maintenance mode' : 'Enable maintenance mode'}
          >
            {toggling === 'maintenance' ? '...' : maintenanceEnabled ? 'DISABLE' : 'ENABLE'}
          </button>
        </div>

        <StatusBadge enabled={maintenanceEnabled} />

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs text-muted font-pixel">Message</span>
            <input
              type="text"
              value={maintenanceMsg}
              onChange={(e) => setMaintenanceMsg(e.target.value)}
              placeholder="Platform under maintenance..."
              className="input mt-1"
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted font-pixel">ETA (ISO datetime)</span>
            <input
              type="datetime-local"
              value={maintenanceEta ? maintenanceEta.slice(0, 16) : ''}
              onChange={(e) => setMaintenanceEta(e.target.value ? new Date(e.target.value).toISOString() : '')}
              className="input mt-1 [color-scheme:dark]"
            />
          </label>
        </div>

        {maintenanceEnabled && status?.maintenance?.updatedAt && (
          <UpdatedInfo updatedAt={status.maintenance.updatedAt} updatedBy={status.maintenance.updatedBy} />
        )}
      </section>

      {/* --- Registration Freeze --- */}
      <section className="bg-surface border border-border rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-white font-bold text-base">Registration Freeze</h2>
            <p className="text-muted text-xs mt-1">Allows browsing but blocks registrations, RSVPs, and team actions</p>
          </div>
          <button
            onClick={() => handleToggle('freeze', freezeEnabled)}
            disabled={toggling === 'freeze'}
            className={`px-4 py-2 rounded font-pixel text-xs transition-colors ${
              freezeEnabled
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-green-700 hover:bg-green-800 text-white'
            } disabled:opacity-50`}
            aria-label={freezeEnabled ? 'Disable registration freeze' : 'Enable registration freeze'}
          >
            {toggling === 'freeze' ? '...' : freezeEnabled ? 'DISABLE' : 'ENABLE'}
          </button>
        </div>

        <StatusBadge enabled={freezeEnabled} />

        <label className="block">
          <span className="text-xs text-muted font-pixel">Message</span>
          <input
            type="text"
            value={freezeMsg}
            onChange={(e) => setFreezeMsg(e.target.value)}
            placeholder="Registrations temporarily unavailable..."
            className="input mt-1"
          />
        </label>

        {freezeEnabled && status?.registrationFreeze?.updatedAt && (
          <UpdatedInfo updatedAt={status.registrationFreeze.updatedAt} updatedBy={status.registrationFreeze.updatedBy} />
        )}
      </section>

      {/* --- Emergency Lockdown --- */}
      <section className="bg-surface border border-border rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-white font-bold text-base">Emergency Lockdown</h2>
            <p className="text-muted text-xs mt-1">Read-only for ALL non-SUPER_ADMIN. No writes allowed.</p>
          </div>
          <button
            onClick={() => handleToggle('lockdown', lockdownEnabled)}
            disabled={toggling === 'lockdown'}
            className={`px-4 py-2 rounded font-pixel text-xs transition-colors ${
              lockdownEnabled
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-green-700 hover:bg-green-800 text-white'
            } disabled:opacity-50`}
            aria-label={lockdownEnabled ? 'Disable emergency lockdown' : 'Enable emergency lockdown'}
          >
            {toggling === 'lockdown' ? '...' : lockdownEnabled ? 'DISABLE' : 'ENABLE'}
          </button>
        </div>

        <StatusBadge enabled={lockdownEnabled} />

        <label className="block">
          <span className="text-xs text-muted font-pixel">Message</span>
          <input
            type="text"
            value={lockdownMsg}
            onChange={(e) => setLockdownMsg(e.target.value)}
            placeholder="Platform operations temporarily suspended..."
            className="input mt-1"
          />
        </label>

        {lockdownEnabled && status?.emergencyLockdown?.updatedAt && (
          <UpdatedInfo updatedAt={status.emergencyLockdown.updatedAt} updatedBy={status.emergencyLockdown.updatedBy} />
        )}
      </section>

      {/* --- Session Status --- */}
      <section className="bg-surface border border-border rounded-lg p-6 space-y-3">
        <h2 className="text-white font-bold text-base">Platform Status</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted text-xs font-pixel block">Active Sessions</span>
            <span className="text-white font-mono">{status?.activeSessions ?? '—'}</span>
          </div>
          <div>
            <span className="text-muted text-xs font-pixel block">Online Users</span>
            <span className="text-white font-mono">{status?.onlineUsers ?? '—'}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

function StatusBadge({ enabled }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-pixel ${
      enabled ? 'bg-red-900/50 text-red-300 border border-red-500/30' : 'bg-green-900/50 text-green-300 border border-green-500/30'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${enabled ? 'bg-red-400 animate-pulse' : 'bg-green-400'}`} />
      {enabled ? 'ACTIVE' : 'INACTIVE'}
    </span>
  );
}

function UpdatedInfo({ updatedAt, updatedBy }) {
  return (
    <div className="text-xs text-muted border-t border-border pt-3 mt-3">
      <span>Last updated: {new Date(updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</span>
      {updatedBy && <span className="ml-3">by: {updatedBy.slice(0, 8)}...</span>}
    </div>
  );
}
