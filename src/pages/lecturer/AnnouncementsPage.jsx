import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function LecturerAnnouncementsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data, error } = await supabase
        .from('announcements')
        .select('id, title, body, course_id, created_at, courses(code,name)')
        .order('created_at', { ascending: false });
      if (error) toast.error(error.message);
      else setRows(data || []);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div>
      <PageHeader title="Announcements" description="Announcements for everyone and for the courses you teach." />
      {loading ? <TableSkeleton cols={2} /> : rows.length === 0 ? (
        <EmptyState icon={Megaphone} title="No announcements" description="There are no announcements for you right now." />
      ) : (
        <div className="space-y-4">
          {rows.map((a) => (
            <article key={a.id} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-gray-900">{a.title}</h2>
                <StatusBadge status={a.course_id ? 'course' : 'everyone'} label={a.course_id ? a.courses?.code || 'Course' : 'Everyone'} />
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{a.body}</p>
              <p className="mt-3 text-xs text-gray-400">{formatDate(a.created_at)}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
