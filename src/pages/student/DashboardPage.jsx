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
          .select('id, course_id, enrolled_at, courses(id, code, name, credits, departments(id, code, name, faculties(id, code, name)))')
          .eq('student_id', profile.id)
          .maybeSingle();
        if (enrollError) throw enrollError;
        setEnrollment(enroll || null);

        const [regRes, ann] = await Promise.all([
          supabase.from('registrations').select('id, created_at, units(id, code, name)').eq('student_id', profile.id).order('created_at', { ascending: false }),
          fetchRelevantAnnouncements({ courseId: enroll?.course_id || null, limit: ANNOUNCEMENT_BANNER_LIMIT }),
        ]);
        if (regRes.error) throw regRes.error;
        setRegistrations(regRes.data || []);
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
        <p className="mt-1 text-sm text-gray-500">Here is your current course and unit information.</p>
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
          <div className="flex items-center gap-2 text-gray-900"><GraduationCap className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">My Course</h3></div>
          {loading ? <div className="mt-4"><CardSkeleton /></div> : enrollment?.courses ? (
            <div className="mt-4 rounded-lg bg-gray-50 p-4">
              <p className="font-medium text-gray-900">{enrollment.courses.code} — {enrollment.courses.name}</p>
              <p className="mt-1 text-sm text-gray-500">
                {enrollment.courses.credits ?? 0} credits
                {enrollment.courses.departments
                  ? ` · ${enrollment.courses.departments.faculties ? `${enrollment.courses.departments.faculties.code} / ` : ''}${enrollment.courses.departments.code}`
                  : ''}
              </p>
              <p className="mt-1 text-sm text-gray-500">Enrolled {formatDate(enrollment.enrolled_at)}</p>
            </div>
          ) : <p className="mt-4 text-sm text-gray-500">You are not enrolled in a course yet.</p>}
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-900"><BookOpen className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">Registered Units</h3></div>
          <div className="mt-4 space-y-2">
            {loading ? <TableSkeleton rows={3} cols={1} /> : registrations.length === 0 ? (
              <p className="text-sm text-gray-500">No registered units yet.</p>
            ) : registrations.map((reg) => (
              <div key={reg.id} className="rounded-lg border border-gray-100 px-3 py-2 text-sm">
                <span className="font-medium text-gray-900">{reg.units?.code}</span> <span className="text-gray-600">— {reg.units?.name}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
