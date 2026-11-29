import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { StickyNote } from 'lucide-react';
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
        .select('*, courses(code,name)')
        .order('created_at', { ascending: false });
      if (error) toast.error(error.message);
      else setRows(data || []);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div>
      <PageHeader title="Internal Memos" description="Notices from school management for lecturers." />
      {loading ? <TableSkeleton cols={2} /> : rows.length === 0 ? (
        <EmptyState icon={StickyNote} title="No internal memos" description="There are no memos for lecturers right now." />
      ) : (
        <div className="space-y-4">
          {rows.map((memo) => (
            <article key={memo.id} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-gray-900">{memo.title}</h2>
                <StatusBadge
                  status={memo.audience === 'lecturers' ? 'lecturers' : 'everyone'}
                  label={memo.audience === 'lecturers' ? 'Internal memo' : 'Everyone'}
                />
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{memo.body}</p>
              <p className="mt-3 text-xs text-gray-400">{formatDate(memo.created_at)}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
