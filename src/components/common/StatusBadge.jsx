const styles = {
  active: 'bg-green-100 text-green-700',
  unenrolled: 'bg-gray-100 text-gray-600',
  everyone: 'bg-indigo-100 text-indigo-700',
  course: 'bg-amber-100 text-amber-700',
  students: 'bg-sky-100 text-sky-700',
  lecturers: 'bg-purple-100 text-purple-700',
  draft: 'bg-amber-100 text-amber-700',
  published: 'bg-green-100 text-green-700',
  paid: 'bg-green-100 text-green-700',
  outstanding: 'bg-red-100 text-red-700',
};

export default function StatusBadge({ status, label }) {
  const key = String(status || '').toLowerCase();
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${styles[key] || 'bg-gray-100 text-gray-700'}`}>
      {label || status}
    </span>
  );
}
