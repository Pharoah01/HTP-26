export default function MetricCard({ label, value, sub }) {
  return (
    <div className="card p-5 flex flex-col gap-2">
      <p className="text-xs text-muted uppercase tracking-widest">{label}</p>
      <p className="font-pixel text-2xl text-purple">{value ?? '-'}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
