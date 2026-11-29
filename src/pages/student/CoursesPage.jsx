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

function RegisteredBadge() {
  return (
    <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
      Registered
    </span>
  );
}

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
  const [selected, setSelected] = useState([]);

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

  const selectableCourses = useMemo(
    () => courses.filter((course) => !regByCourse.has(course.id)),
    [courses, regByCourse],
  );

  const allSelected = selectableCourses.length > 0
    && selectableCourses.every((course) => selected.includes(course.id));

  const selectedAvailable = useMemo(
    () => selected.filter((id) => !regByCourse.has(id)),
    [selected, regByCourse],
  );

  const registeredCredits = useMemo(
    () => courses
      .filter((course) => regByCourse.has(course.id))
      .reduce((sum, course) => sum + Number(course.credits || 0), 0),
    [courses, regByCourse],
  );

  // A selection only makes sense for the session/semester currently shown.
  useEffect(() => { setSelected([]); }, [session, semester]);

  const toggleSelected = (courseId) => {
    setSelected((prev) => (
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    ));
  };

  const toggleSelectAll = () => {
    setSelected(allSelected ? [] : selectableCourses.map((course) => course.id));
  };

  const registerCourses = async (courseIds) => {
    const cleanSession = session.trim();
    if (!cleanSession) return toast.error('Enter a session, for example 2025/2026.');

    const ids = [...new Set(courseIds)].filter((id) => !regByCourse.has(id));
    if (ids.length === 0) return;

    setBusyId(ids.length === 1 ? ids[0] : 'bulk');
    try {
      const { error } = await supabase.from('course_registrations').insert(
        ids.map((courseId) => ({
          student_id: profile.id,
          course_id: courseId,
          session: cleanSession,
          semester,
          registered_by: profile.id,
        })),
      );
      if (error) throw error;
      toast.success(ids.length === 1 ? 'Course registered' : `${ids.length} courses registered`);
      setSelected((prev) => prev.filter((id) => !ids.includes(id)));
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to register courses.');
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
  const registeredCount = regByCourse.size;

  return (
    <div>
      <PageHeader
        title="My Courses"
        description={department
          ? `${department.code} — ${department.name}${department.faculties ? ` · ${department.faculties.name}` : ''}. Register one or more courses you are taking this session.`
          : 'Register the courses offered by your department.'}
      />

      {!loading && enrollment && (
        <div className="mb-4 grid gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:max-w-2xl sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Session</label>
            <input
              value={session}
              onChange={(e) => setSession(e.target.value)}
              placeholder="2025/2026"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            >
              {SEMESTERS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <p className="text-xs text-gray-500 sm:col-span-2">
            {registeredCount} course{registeredCount === 1 ? '' : 's'} registered · {registeredCredits} credit{registeredCredits === 1 ? '' : 's'} for {session.trim() || 'this session'} {semester}.
          </p>
        </div>
      )}

      {!loading && enrollment && selectableCourses.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm font-medium text-indigo-900">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            Select all available courses
          </label>
          <button
            type="button"
            onClick={() => registerCourses(selectedAvailable)}
            disabled={selectedAvailable.length === 0 || busyId === 'bulk'}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
          >
            {busyId === 'bulk'
              ? 'Registering...'
              : selectedAvailable.length > 0
                ? `Register selected (${selectedAvailable.length})`
                : 'Register selected'}
          </button>
        </div>
      )}

      {loading ? <TableSkeleton cols={4} /> : !enrollment ? (
        <EmptyState icon={BookOpen} title="Not enrolled in a department" description="Ask an admin to enroll you in a department before registering for courses." />
      ) : courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses available" description="Your department does not have any courses yet." />
      ) : (
        <>
          {/* Mobile: card list */}
          <div className="space-y-3 sm:hidden">
            {courses.map((course) => {
              const registration = regByCourse.get(course.id);
              const busy = busyId === course.id;
              const checked = selected.includes(course.id);
              return (
                <div key={course.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    {!registration && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(course.id)}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        aria-label={`Select ${course.code}`}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-gray-900">{course.code}</p>
                        <span className="text-xs text-gray-500">{course.credits ?? '—'} credits</span>
                        {registration && <RegisteredBadge />}
                      </div>
                      <p className="mt-1 text-sm text-gray-700">{course.name}</p>
                      {course.description && <p className="mt-1 text-xs text-gray-500">{course.description}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    {registration ? (
                      <button type="button" disabled={busy} onClick={() => setDropTarget(registration)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">{busy ? 'Working...' : 'Drop'}</button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => registerCourses([course.id])} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? 'Working...' : 'Register'}</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop: table */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm sm:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="w-10 px-4 py-3 font-medium">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        disabled={selectableCourses.length === 0}
                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                        aria-label="Select all available courses"
                      />
                    </th>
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
                    const checked = selected.includes(course.id);
                    return (
                      <tr key={course.id}>
                        <td className="px-4 py-3">
                          {registration ? <span className="block h-4 w-4" /> : (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelected(course.id)}
                              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                              aria-label={`Select ${course.code}`}
                            />
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">{course.code}</td>
                        <td className="px-4 py-3">
                          <p className="text-gray-700">{course.name}</p>
                          {course.description && <p className="text-xs text-gray-500">{course.description}</p>}
                        </td>
                        <td className="px-4 py-3 text-gray-700">{course.credits ?? '—'}</td>
                        <td className="px-4 py-3">
                          {registration ? <RegisteredBadge /> : (
                            <span className="text-xs text-gray-400">Not registered</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {registration ? (
                            <button type="button" disabled={busy} onClick={() => setDropTarget(registration)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">{busy ? 'Working...' : 'Drop'}</button>
                          ) : (
                            <button type="button" disabled={busy} onClick={() => registerCourses([course.id])} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? 'Working...' : 'Register'}</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!dropTarget}
        title="Drop course"
        message="Drop this course from your registration for the selected session and semester?"
        confirmLabel="Drop course"
        danger
        loading={busyId === dropTarget?.course_id}
        onClose={() => !busyId && setDropTarget(null)}
        onConfirm={drop}
      />
    </div>
  );
}
