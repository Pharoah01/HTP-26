// Generic badge — pass variant: 'green' | 'red' | 'yellow' | 'purple' | 'default'
const VARIANTS = {
  green: 'badge-green',
  red: 'badge-red',
  yellow: 'badge-yellow',
  purple: 'badge-purple',
  default: 'badge',
};

export default function Badge({ children, variant = 'default', className = '' }) {
  return (
    <span className={`${VARIANTS[variant] || 'badge'} text-xs ${className}`}>
      {children}
    </span>
  );
}
