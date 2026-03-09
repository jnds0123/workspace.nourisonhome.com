import clsx from 'clsx';
import { PRESENCE_COLORS } from '../../utils/constants';

export function PresenceDot({ presence = 'offline', size = 'md' }) {
  const sizeClasses = { sm: 'w-2 h-2', md: 'w-2.5 h-2.5', lg: 'w-3 h-3' };
  return (
    <span className={clsx('rounded-full flex-shrink-0', PRESENCE_COLORS[presence], sizeClasses[size])} />
  );
}
