import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { GraduationCap, Network, UserCheck, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../../lib/supabaseClient.js';
import { CardSkeleton, TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import { formatDate } from '../../lib/formatters.js';

const statCards = [
  { key: 'total_students', label: 'Total students', icon: Users },
  { key: 'total_departments', label: 'Departments', icon: Network },
  { key: 'total_courses', label: 'Courses', icon: GraduationCap },
  { key: 'total_registrations', label: 'Course registrations', icon: UserCheck },
];

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [chart, setChart] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [statsRes, chartRes, recentRes] = await Promise.all([
          supabase.rpc('admin_dashboard_stats'),
          supabase.rpc('admin_students_per_course'),
          supabase.rpc('admin_recent_enrollments', { p_limit: 5 }),
        ]);
        if (statsRes.error) throw statsRes.error;
        if (chartRes.error) throw chartRes.error;
        if (recentRes.error) throw recentRes.error;
        setStats(statsRes.data || {});
        setChart((chartRes.data || []).map((r) => ({ name: r.course_code || r.course_name, students: Number(r.student_count || 0), fullName: r.course_name })));
        setRecent(recentRes.data || []);
      } catch (error) {
        toast.error(error.message || 'Failed to load dashboard.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? statCards.map((c) => <CardSkeleton key={c.key} />) : statCards.map(({ key, label, icon }) => {
          const Icon = icon;
          return (
            <div key={key} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="mt-2 text-3xl font-semibold text-gray-900">{stats?.[key] ?? 0}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600"><Icon className="h-5 w-5" /></div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-3">
          <h2 className="text-lg font-semibold text-gray-900">Students per course</h2>
          <p className="text-sm text-gray-500">Number of students registered for each course.</p>
          <div className="mt-4 h-80">
            {loading ? <div className="h-full animate-pulse rounded bg-gray-100" /> : chart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">No course data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value, _name, props) => [value, props.payload.fullName]} />
                  <Bar dataKey="students" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
          <h2 className="text-lg font-semibold text-gray-900">Recent enrollments</h2>
          <p className="text-sm text-gray-500">Latest 5 department enrollments.</p>
          <div className="mt-4 space-y-3">
            {loading ? <TableSkeleton rows={5} cols={1} /> : recent.length === 0 ? (
              <p className="text-sm text-gray-500">No enrollments yet.</p>
            ) : recent.map((item) => (
              <div key={item.enrollment_id} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
                <AvatarInitials name={item.student_name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{item.student_name}</p>
                  <p className="truncate text-xs text-gray-500">{item.department_code} — {item.department_name}</p>
                </div>
                <span className="shrink-0 text-xs text-gray-400">{formatDate(item.enrolled_at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
