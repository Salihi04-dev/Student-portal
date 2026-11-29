import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BookOpen, ClipboardList, GraduationCap, StickyNote, Users } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import { CardSkeleton, TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function LecturerDashboardPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [memos, setMemos] = useState([]);
  const [membership, setMembership] = useState(null);
  const [results, setResults] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [courseRes, studentsRes, memoRes, membershipRes, resultsRes] = await Promise.all([
          supabase.from('lecturer_courses').select('course_id, courses(id, code, name, credits)').eq('lecturer_id', profile.id),
          supabase.from('lecturer_students_overview').select('student_id, course_id, course_code, course_name, full_name, email, student_number, session, semester, registered_at'),
          supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(3),
          supabase.from('lecturer_profiles').select('faculty_id, department_id, faculties(name), departments(code, name)').eq('lecturer_id', profile.id).maybeSingle(),
          supabase.from('results').select('id, published'),
        ]);
        if (courseRes.error) throw courseRes.error;
        if (studentsRes.error) throw studentsRes.error;
        if (memoRes.error) throw memoRes.error;
        setCourses((courseRes.data || []).map((row) => row.courses).filter(Boolean));
        setStudents(studentsRes.data || []);
        setMemos(memoRes.data || []);
        setMembership(membershipRes.error ? null : membershipRes.data);
        setResults(resultsRes.error ? [] : (resultsRes.data || []));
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

  const studentsByCourse = useMemo(() => {
    const map = new Map();
    for (const row of students) map.set(row.course_id, (map.get(row.course_id) || 0) + 1);
    return map;
  }, [students]);

  const publishedResults = results.filter((row) => row.published).length;

  const stats = [
    { label: 'Assigned courses', value: courses.length, icon: GraduationCap },
    { label: 'Students', value: uniqueStudents.length, icon: Users },
    { label: 'Results entered', value: results.length, icon: ClipboardList },
    { label: 'Published results', value: publishedResults, icon: BookOpen },
  ];

  const quickActions = [
    { to: '/lecturer/students', label: 'My Students', icon: Users },
    { to: '/lecturer/results', label: 'Enter Results', icon: ClipboardList },
    { to: '/lecturer/announcements', label: 'Internal Memos', icon: StickyNote },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-gray-900">Welcome, {profile?.full_name?.split(' ')[0] || 'Lecturer'}!</h2>
        {membership && (
          <p className="mt-2 text-sm font-medium text-indigo-700">
            {membership.faculties?.name || 'College'}
            {membership.departments ? ` · ${membership.departments.code} — ${membership.departments.name}` : ''}
          </p>
        )}
        <p className="mt-1 text-sm text-gray-500">You can view students and enter results for the courses assigned to you.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {quickActions.map(({ to, label, icon }) => {
            const Icon = icon;
            return (
              <Link
                key={to}
                to={to}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Icon className="h-4 w-4" /> {label}
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? [1, 2, 3, 4].map((i) => <CardSkeleton key={i} />) : stats.map(({ label, value, icon }) => {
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
              <div key={course.id} className="rounded-lg border border-gray-100 px-3 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium text-gray-900">{course.code}</span> <span className="text-gray-600">— {course.name}</span>
                    <p className="mt-1 text-xs text-gray-400">
                      {course.credits ?? 0} credits · {studentsByCourse.get(course.id) || 0} student{studentsByCourse.get(course.id) === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex gap-3 text-xs font-medium">
                    <Link to="/lecturer/students" className="text-indigo-700 hover:text-indigo-800">Students</Link>
                    <Link to="/lecturer/results" className="text-indigo-700 hover:text-indigo-800">Results</Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-gray-900"><StickyNote className="h-5 w-5 text-indigo-600" /><h3 className="text-lg font-semibold">Internal Memos</h3></div>
            <Link to="/lecturer/announcements" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">View all</Link>
          </div>
          <div className="space-y-3">
            {loading ? <TableSkeleton rows={3} cols={1} /> : memos.length === 0 ? (
              <p className="text-sm text-gray-500">No internal memos yet.</p>
            ) : memos.map((memo) => (
              <div key={memo.id} className="rounded-lg border border-gray-100 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-gray-900">{memo.title}</p>
                  <StatusBadge
                    status={memo.audience === 'lecturers' ? 'lecturers' : 'everyone'}
                    label={memo.audience === 'lecturers' ? 'Internal memo' : 'Everyone'}
                  />
                </div>
                <p className="mt-1 text-sm text-gray-600">{memo.body.length > 140 ? `${memo.body.slice(0, 140)}…` : memo.body}</p>
                <p className="mt-2 text-xs text-gray-400">{formatDate(memo.created_at)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
