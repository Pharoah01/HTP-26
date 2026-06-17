export default function Spinner({ size = 'sm' }) {
  const s = size === 'lg' ? 'w-8 h-8 border-2' : 'w-4 h-4 border-2';
  return (
    <span
      className={`${s} rounded-full border-purple border-t-transparent animate-spin inline-block`}
      role="status" aria-label="Loading"
    />
  );
}
