import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BookOpen, GraduationCap, Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import { ANNOUNCEMENT_BANNER_LIMIT } from '../../lib/constants.js';
import { fetchRelevantAnnouncements } from '../../lib/announcements.js';
import { CardSkeleton, TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function StudentDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const { data: enroll, error: enrollError } = await supabase
          .from('enrollments')
          .select('id, department_id, enrolled_at, departments(id, code, name, faculties(id, name))')
          .eq('student_id', profile.id)
          .maybeSingle();
        if (enrollError) throw enrollError;
        setEnrollment(enroll || null);

        const { data: registrationRows, error: regError } = await supabase
          .from('course_registrations')
          .select('id, course_id, session, semester, created_at, courses(id, code, name, credits)')
          .eq('student_id', profile.id)
          .order('session', { ascending: false })
          .order('semester', { ascending: true });
        if (regError) throw regError;

        const rows = registrationRows || [];
        setRegistrations(rows);
        const ann = await fetchRelevantAnnouncements({
          courseIds: rows.map((row) => row.course_id),
          limit: ANNOUNCEMENT_BANNER_LIMIT,
        });
        setAnnouncements(ann || []);
      } catch (error) {
        toast.error(error.message || 'Failed to load dashboard.');
      } finally {
        setLoading(false);
      }
    }
    if (profile?.id) load();
  }, [profile?.id]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-gray-900">Welcome, {profile?.full_name?.split(' ')[0] || 'Student'}!</h2>
        <p className="mt-1 text-sm text-gray-500">Here is your department, registered courses, and latest notices.</p>
      </section>

      {!loading && announcements.length > 0 && (
        <section className="rounded-xl border border-indigo-100 bg-indigo-50 p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-indigo-800">
              <Megaphone className="h-5 w-5" />
              <h3 className="font-semibold">Latest announcements</h3>
            </div>
            <Link to="/student/announcements" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">View all</Link>
          </div>
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="rounded-lg bg-white/80 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-gray-900">{a.title}</p>
                  <StatusBadge status={a.course_id ? 'course' : 'everyone'} label={a.course_id ? a.courses?.code || 'Course' : 'Everyone'} />
                </div>
                <p className="mt-1 text-sm text-gray-600">{a.body.length > 180 ? `${a.body.slice(0, 180)}…` : a.body}</p>
                <p className="mt-2 text-xs text-gray-400">{formatDate(a.created_at)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-900"><GraduationCap className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">My Department</h3></div>
          {loading ? <div className="mt-4"><CardSkeleton /></div> : enrollment?.departments ? (
            <div className="mt-4 rounded-lg bg-gray-50 p-4">
              <p className="font-medium text-gray-900">{enrollment.departments.code} — {enrollment.departments.name}</p>
              <p className="mt-1 text-sm text-gray-500">
                {enrollment.departments.faculties ? enrollment.departments.faculties.name : 'College not set'}
              </p>
              <p className="mt-1 text-sm text-gray-500">Enrolled {formatDate(enrollment.enrolled_at)}</p>
            </div>
          ) : <p className="mt-4 text-sm text-gray-500">You are not enrolled in a department yet.</p>}
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-gray-900"><BookOpen className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">Registered Courses</h3></div>
            <Link to="/student/courses" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">Manage</Link>
          </div>
          <div className="mt-4 space-y-2">
            {loading ? <TableSkeleton rows={3} cols={1} /> : registrations.length === 0 ? (
              <p className="text-sm text-gray-500">No registered courses yet.</p>
            ) : registrations.slice(0, 5).map((reg) => (
              <div key={reg.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                <span><span className="font-medium text-gray-900">{reg.courses?.code}</span> <span className="text-gray-600">— {reg.courses?.name}</span></span>
                <span className="text-xs text-gray-400">{reg.session} · {reg.semester}</span>
              </div>
            ))}
            {registrations.length > 5 && (
              <p className="text-xs text-gray-500">+ {registrations.length - 5} more course{registrations.length - 5 === 1 ? '' : 's'}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
