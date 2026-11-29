import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import { fetchRelevantAnnouncements } from '../../lib/announcements.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function StudentAnnouncementsPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const { data: registrations, error: regError } = await supabase
          .from('course_registrations')
          .select('course_id')
          .eq('student_id', profile.id);
        if (regError) throw regError;
        const data = await fetchRelevantAnnouncements({
          courseIds: (registrations || []).map((row) => row.course_id),
        });
        setItems(data);
      } catch (error) {
        toast.error(error.message || 'Failed to load announcements.');
      } finally {
        setLoading(false);
      }
    }
    if (profile?.id) load();
  }, [profile?.id]);

  return (
    <div>
      <PageHeader title="Announcements" description="Notices for everyone and the courses you registered for, newest first." />
      {loading ? <TableSkeleton rows={4} cols={1} /> : items.length === 0 ? (
        <EmptyState icon={Megaphone} title="No announcements" description="There are no announcements for you right now." />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article key={item.id} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-gray-900">{item.title}</h2>
                <StatusBadge status={item.course_id ? 'course' : 'everyone'} label={item.course_id ? item.courses?.code || 'Course' : 'Everyone'} />
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{item.body}</p>
              <p className="mt-3 text-xs text-gray-400">{formatDate(item.created_at)}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
