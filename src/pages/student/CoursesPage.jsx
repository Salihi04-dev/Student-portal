import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BookOpen } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { SEMESTERS, currentSession } from '../../lib/grades.js';

export default function StudentCoursesPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState(null);
  const [courses, setCourses] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [session, setSession] = useState(currentSession());
  const [semester, setSemester] = useState('First');
  const [busyId, setBusyId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: enroll, error: enrollError } = await supabase
      .from('enrollments')
      .select('id, department_id, departments(id, code, name, faculties(id, name))')
      .eq('student_id', profile.id)
      .maybeSingle();
    if (enrollError) toast.error(enrollError.message);
    setEnrollment(enroll || null);

    if (enroll?.department_id) {
      const [coursesRes, regRes] = await Promise.all([
        supabase
          .from('courses')
          .select('id, code, name, credits, description')
          .eq('department_id', enroll.department_id)
          .order('code'),
        supabase
          .from('course_registrations')
          .select('id, course_id, session, semester, created_at')
          .eq('student_id', profile.id),
      ]);
      if (coursesRes.error) toast.error(coursesRes.error.message); else setCourses(coursesRes.data || []);
      if (regRes.error) toast.error(regRes.error.message); else setRegistrations(regRes.data || []);
    } else {
      setCourses([]);
      setRegistrations([]);
    }
    setLoading(false);
  }, [profile.id]);

  useEffect(() => { load(); }, [load]);

  const regByCourse = useMemo(() => {
    const map = new Map();
    for (const registration of registrations) {
      if (registration.session === session.trim() && registration.semester === semester) {
        map.set(registration.course_id, registration);
      }
    }
    return map;
  }, [registrations, session, semester]);

  const register = async (courseId) => {
    const cleanSession = session.trim();
    if (!cleanSession) return toast.error('Enter a session, for example 2025/2026.');
    setBusyId(courseId);
    try {
      const { error } = await supabase.from('course_registrations').insert({
        student_id: profile.id,
        course_id: courseId,
        session: cleanSession,
        semester,
        registered_by: profile.id,
      });
      if (error) throw error;
      toast.success('Course registered');
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to register course.');
    } finally {
      setBusyId(null);
    }
  };

  const drop = async () => {
    if (!dropTarget) return;
    setBusyId(dropTarget.course_id);
    try {
      const { error } = await supabase
        .from('course_registrations')
        .delete()
        .eq('id', dropTarget.id)
        .eq('student_id', profile.id);
      if (error) throw error;
      toast.success('Course dropped');
      setDropTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to drop course.');
    } finally {
      setBusyId(null);
    }
  };

  const department = enrollment?.departments;

  return (
    <div>
      <PageHeader
        title="My Courses"
        description={department
          ? `${department.code} — ${department.name}${department.faculties ? ` · ${department.faculties.name}` : ''}. Register the courses you are taking this session.`
          : 'Register the courses offered by your department.'}
      />

      {!loading && enrollment && (
        <div className="mb-4 grid gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-2 sm:max-w-xl">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Session</label>
            <input
              value={session}
              onChange={(e) => setSession(e.target.value)}
              placeholder="2025/2026"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Semester</label>
            <select value={semester} onChange={(e) => setSemester(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              {SEMESTERS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        </div>
      )}

      {loading ? <TableSkeleton cols={4} /> : !enrollment ? (
        <EmptyState icon={BookOpen} title="Not enrolled in a department" description="Ask an admin to enroll you in a department before registering for courses." />
      ) : courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses available" description="Your department does not have any courses yet." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Credits</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {courses.map((course) => {
                  const registration = regByCourse.get(course.id);
                  const busy = busyId === course.id;
                  return (
                    <tr key={course.id}>
                      <td className="px-4 py-3 font-medium text-gray-900">{course.code}</td>
                      <td className="px-4 py-3">
                        <p className="text-gray-700">{course.name}</p>
                        {course.description && <p className="text-xs text-gray-500">{course.description}</p>}
                      </td>
                      <td className="px-4 py-3 text-gray-700">{course.credits ?? '—'}</td>
                      <td className="px-4 py-3">
                        {registration ? (
                          <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">Registered</span>
                        ) : (
                          <span className="text-xs text-gray-400">Not registered</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {registration ? (
                          <button type="button" disabled={busy} onClick={() => setDropTarget(registration)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">{busy ? 'Working...' : 'Drop'}</button>
                        ) : (
                          <button type="button" disabled={busy} onClick={() => register(course.id)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? 'Working...' : 'Register'}</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!dropTarget}
        title="Drop course"
        message="Drop this course from your registration for the selected session and semester?"
        confirmLabel="Drop course"
        danger
        loading={!!busyId}
        onClose={() => !busyId && setDropTarget(null)}
        onConfirm={drop}
      />
    </div>
  );
}
