import { usePlatformStore } from '../../store/platformStore.js';

export default function MaintenancePage() {
  const { maintenance, registrationFreeze, emergencyLockdown } = usePlatformStore();

  // Determine which mode to display
  let title = 'Platform Under Maintenance';
  let message = 'We are performing scheduled maintenance. Please check back later.';
  let eta = null;
  let modeLabel = 'Maintenance Mode';

  if (maintenance.enabled) {
    title = 'Platform Under Maintenance';
    message = maintenance.message || message;
    eta = maintenance.eta;
    modeLabel = 'Maintenance Mode';
  } else if (emergencyLockdown.enabled) {
    title = 'Platform Operations Temporarily Suspended';
    message = emergencyLockdown.message || 'Platform operations have been temporarily suspended.';
    modeLabel = 'Emergency Lockdown';
  } else if (registrationFreeze.enabled) {
    title = 'Registrations Temporarily Unavailable';
    message = registrationFreeze.message || 'Registrations are temporarily unavailable.';
    modeLabel = 'Registration Freeze';
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <div className="max-w-lg w-full text-center space-y-6">
        {/* Icon */}
        <div className="text-6xl mb-4" aria-hidden="true">🛠️</div>

        {/* Title */}
        <h1 className="glow-title text-purple text-2xl md:text-3xl">
          Hack The Planet 2026
        </h1>

        <h2 className="text-lg md:text-xl font-pixel text-white">
          {title}
        </h2>

        {/* Mode badge */}
        <span className="inline-block px-3 py-1 bg-red-900/50 border border-red-500/30 rounded text-red-300 text-xs font-pixel">
          {modeLabel}
        </span>

        {/* Message */}
        <p className="text-muted text-sm md:text-base leading-relaxed">
          {message}
        </p>

        {/* ETA */}
        {eta && (
          <div className="bg-surface border border-border rounded-lg p-4">
            <p className="text-xs font-pixel text-muted mb-1">EXPECTED RETURN</p>
            <p className="text-green-400 font-mono text-sm">
              {new Date(eta).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'Asia/Kolkata',
              })}
            </p>
          </div>
        )}

        {/* Status indicator */}
        <div className="flex items-center justify-center gap-2 mt-8">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
          <span className="text-xs text-muted font-pixel">SYSTEM OFFLINE</span>
        </div>
      </div>
    </div>
  );
}
