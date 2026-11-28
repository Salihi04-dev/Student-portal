import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BookOpen, GraduationCap, Megaphone, Users } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import { CardSkeleton, TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function LecturerDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [membership, setMembership] = useState(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [courseRes, studentsRes, annRes, membershipRes] = await Promise.all([
          supabase.from('lecturer_courses').select('course_id, courses(id, code, name, credits)').eq('lecturer_id', profile.id),
          supabase.from('lecturer_students_overview').select('student_id, course_id, course_code, course_name, full_name, email, student_number, enrolled_at'),
          supabase.from('announcements').select('id, title, body, course_id, created_at, courses(code,name)').order('created_at', { ascending: false }).limit(3),
          supabase.from('lecturer_profiles').select('faculty_id, department_id, faculties(name), departments(code, name)').eq('lecturer_id', profile.id).maybeSingle(),
        ]);
        if (courseRes.error) throw courseRes.error;
        if (studentsRes.error) throw studentsRes.error;
        if (annRes.error) throw annRes.error;
        setCourses((courseRes.data || []).map((row) => row.courses).filter(Boolean));
        setStudents(studentsRes.data || []);
        setAnnouncements(annRes.data || []);
        setMembership(membershipRes.error ? null : membershipRes.data);
      } catch (error) {
        toast.error(error.message || 'Failed to load dashboard.');
      } finally {
        setLoading(false);
      }
    }
    if (profile?.id) load();
  }, [profile?.id]);

  const uniqueStudents = useMemo(() => {
    const map = new Map();
    for (const row of students) map.set(row.student_id, row);
    return [...map.values()];
  }, [students]);

  const stats = [
    { label: 'Assigned courses', value: courses.length, icon: GraduationCap },
    { label: 'Students', value: uniqueStudents.length, icon: Users },
    { label: 'Course registrations', value: students.length, icon: BookOpen },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-gray-900">Welcome, {profile?.full_name?.split(' ')[0] || 'Lecturer'}!</h2>
        {membership && (
          <p className="mt-2 text-sm font-medium text-indigo-700">
            {membership.faculties?.name || 'Faculty'}
            {membership.departments ? ` · ${membership.departments.code} — ${membership.departments.name}` : ''}
          </p>
        )}
        <p className="mt-1 text-sm text-gray-500">You can view students enrolled in the courses assigned to you.</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        {loading ? [1, 2, 3].map((i) => <CardSkeleton key={i} />) : stats.map(({ label, value, icon }) => {
          const Icon = icon;
          return (
            <div key={label} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="mt-2 text-3xl font-semibold text-gray-900">{value}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600"><Icon className="h-5 w-5" /></div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-900"><GraduationCap className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">My courses</h3></div>
          <div className="mt-4 space-y-2">
            {loading ? <TableSkeleton rows={3} cols={1} /> : courses.length === 0 ? (
              <p className="text-sm text-gray-500">No courses assigned yet. Contact an administrator.</p>
            ) : courses.map((course) => (
              <div key={course.id} className="rounded-lg border border-gray-100 px-3 py-2 text-sm">
                <span className="font-medium text-gray-900">{course.code}</span> <span className="text-gray-600">— {course.name}</span>
                <span className="ml-2 text-xs text-gray-400">{course.credits ?? 0} credits</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-gray-900"><Megaphone className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">Announcements</h3></div>
            <Link to="/lecturer/announcements" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">View all</Link>
          </div>
          <div className="space-y-3">
            {loading ? <TableSkeleton rows={3} cols={1} /> : announcements.length === 0 ? (
              <p className="text-sm text-gray-500">No announcements yet.</p>
            ) : announcements.map((a) => (
              <div key={a.id} className="rounded-lg border border-gray-100 p-3">
                <p className="font-medium text-gray-900">{a.title}</p>
                <p className="mt-1 text-sm text-gray-600">{a.body.length > 140 ? `${a.body.slice(0, 140)}…` : a.body}</p>
                <p className="mt-2 text-xs text-gray-400">{formatDate(a.created_at)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
