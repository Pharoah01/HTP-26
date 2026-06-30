import { useAuthStore } from '../../store/authStore.js';

export default function WriteAccessWarning() {
  const { user } = useAuthStore();
  if (user?.role !== 'SUPER_ADMIN') return null;

  return (
    <div className="border border-yellow-700/60 bg-yellow-900/10 p-3 sm:p-4 flex items-start sm:items-center gap-2 sm:gap-3">
      <span className="text-yellow-400 text-sm sm:text-base shrink-0">⚠️</span>
      <p className="text-xs text-yellow-200/80 leading-relaxed">
        <span className="font-pixel text-yellow-400 uppercase tracking-widest">Caution</span> — Do not perform write operations unless you understand what this page does. Contact the developer if unsure.
      </p>
    </div>
  );
}
