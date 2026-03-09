import clsx from 'clsx';

export function StatusBadge({ name, color, size = 'md' }) {
  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs',
    lg: 'px-3 py-1 text-sm',
  };

  return (
    <span
      className={clsx('badge font-medium', sizeClasses[size])}
      style={{
        backgroundColor: color ? `${color}20` : '#f3f4f6',
        color: color || '#374151',
        border: `1px solid ${color ? `${color}40` : '#e5e7eb'}`,
      }}
    >
      {name}
    </span>
  );
}
