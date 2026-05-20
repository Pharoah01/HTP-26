/**
 * Session expiry warning modal.
 * Shows a countdown before auto-logout.
 * Cyberpunk-styled with neon warning state.
 */
export default function SessionWarningModal({ countdown, onStay, onLogout }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div
        className="w-full max-w-sm mx-4 border border-yellow-500/60 bg-[#0a0714] p-6 flex flex-col items-center gap-4 text-center"
        style={{ boxShadow: '0 0 40px rgba(234,179,8,0.15), inset 0 0 0 1px rgba(234,179,8,0.1)' }}
      >
        {/* Warning icon */}
        <div className="w-14 h-14 rounded-full border-2 border-yellow-500 flex items-center justify-center">
          <span className="font-pixel text-yellow-500 text-xl">!</span>
        </div>

        <h2 className="font-pixel text-yellow-500 text-sm uppercase tracking-widest">Session Expiring</h2>

        <p className="text-muted text-xs leading-relaxed">
          Your session will expire due to inactivity. You will be logged out automatically.
        </p>

        {/* Countdown */}
        <div className="border border-yellow-500/40 bg-yellow-500/5 px-6 py-3 rounded-sm">
          <span className="font-pixel text-yellow-500 text-2xl tracking-widest">{countdown}s</span>
        </div>

        {/* Actions */}
        <div className="flex gap-3 w-full mt-2">
          <button
            onClick={onStay}
            className="flex-1 py-3 text-xs font-pixel uppercase tracking-widest border border-purple bg-purple/10 text-purple-2 hover:bg-purple/20 transition-colors"
          >
            Stay Logged In
          </button>
          <button
            onClick={onLogout}
            className="flex-1 py-3 text-xs font-pixel uppercase tracking-widest border border-red-500/60 text-red-400 hover:bg-red-900/10 transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
