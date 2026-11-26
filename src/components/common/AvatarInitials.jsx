import { getInitials } from '../../lib/formatters.js';

export default function AvatarInitials({ name, className = '' }) {
  return (
    <div
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 ${className}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
