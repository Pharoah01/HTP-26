import { usePlatformStore } from '../../store/platformStore.js';
import { useAuthStore } from '../../store/authStore.js';

/**
 * Displays a warning banner when platform is in a restricted mode.
 * Only shown to non-SUPER_ADMIN users.
 * SUPER_ADMIN sees a different "mode active" indicator.
 */
export default function PlatformModeBanner() {
  const { maintenance, registrationFreeze, emergencyLockdown } = usePlatformStore();
  const { user } = useAuthStore();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  // SUPER_ADMIN sees a compact admin indicator
  if (isSuperAdmin) {
    const activeModes = [];
    if (maintenance.enabled) activeModes.push('Maintenance');
    if (registrationFreeze.enabled) activeModes.push('Reg. Freeze');
    if (emergencyLockdown.enabled) activeModes.push('Lockdown');

    if (activeModes.length === 0) return null;

    return (
      <div className="bg-yellow-900/30 border-b border-yellow-500/30 px-4 py-2 text-center" role="status">
        <span className="text-yellow-300 text-xs font-pixel">
          ⚠️ ACTIVE: {activeModes.join(' + ')} — You have full access (SUPER_ADMIN)
        </span>
      </div>
    );
  }

  // Non-SUPER_ADMIN: show restriction banners
  if (maintenance.enabled) return null; // They'll be on the maintenance page

  if (emergencyLockdown.enabled) {
    return (
      <div className="bg-red-900/30 border-b border-red-500/30 px-4 py-2 text-center" role="alert">
        <span className="text-red-300 text-xs font-pixel">
          🔒 EMERGENCY LOCKDOWN — Read-only access. Write operations are suspended.
        </span>
      </div>
    );
  }

  if (registrationFreeze.enabled) {
    return (
      <div className="bg-orange-900/30 border-b border-orange-500/30 px-4 py-2 text-center" role="alert">
        <span className="text-orange-300 text-xs font-pixel">
          ❄️ REGISTRATION FREEZE — Registrations, RSVPs, and team actions are temporarily unavailable.
        </span>
      </div>
    );
  }

  return null;
}
