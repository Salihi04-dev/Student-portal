import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import TempPasswordModal from '../../components/common/TempPasswordModal.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function AdminStudentDetailPage() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState(null);
  const [courses, setCourses] = useState([]);
  const [courseUnits, setCourseUnits] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [enrollModal, setEnrollModal] = useState(false);
  const [registerModal, setRegisterModal] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [enrollFacultyId, setEnrollFacultyId] = useState('');
  const [enrollDepartmentId, setEnrollDepartmentId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmCourse, setConfirmCourse] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetPasswordData, setResetPasswordData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [profileRes, coursesRes, regRes] = await Promise.all([
      supabase.from('admin_students_overview').select('*').eq('id', id).maybeSingle(),
      supabase.from('courses').select('id, department_id, code, name, credits, departments(id, faculty_id, code, name, faculties(id, name))').order('name'),
      supabase.from('registrations').select('id, created_at, unit_id, units(id, code, name, course_id)').eq('student_id', id).order('created_at', { ascending: false }),
    ]);

    if (profileRes.error) toast.error(profileRes.error.message);
    setStudent(profileRes.data || null);
    if (coursesRes.error) toast.error(coursesRes.error.message);
    setCourses(coursesRes.data || []);
    if (regRes.error) toast.error(regRes.error.message);
    setRegistrations(regRes.data || []);

    const courseId = profileRes.data?.course_id;
    if (courseId) {
      const { data, error } = await supabase.from('units').select('id, code, name').eq('course_id', courseId).order('name');
      if (error) toast.error(error.message);
      setCourseUnits(data || []);
    } else {
      setCourseUnits([]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const enrolledCourse = useMemo(() => courses.find((c) => c.id === student?.course_id) || null, [courses, student?.course_id]);
  const availableUnits = useMemo(() => {
    const registeredIds = new Set(registrations.map((r) => r.unit_id));
    return courseUnits.filter((u) => !registeredIds.has(u.id));
  }, [courseUnits, registrations]);

  const enrollFaculties = useMemo(() => {
    const map = new Map();
    courses.forEach((course) => {
      const faculty = course.departments?.faculties;
      if (faculty) map.set(faculty.id, faculty);
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [courses]);

  const enrollDepartments = useMemo(() => {
    const map = new Map();
    courses.forEach((course) => {
      const department = course.departments;
      if (department) map.set(department.id, department);
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [courses]);

  const filteredEnrollDepartments = useMemo(
    () => enrollDepartments.filter((department) => !enrollFacultyId || department.faculty_id === enrollFacultyId),
    [enrollDepartments, enrollFacultyId],
  );

  const filteredEnrollCourses = useMemo(() => courses.filter((course) => {
    if (enrollFacultyId && course.departments?.faculty_id !== enrollFacultyId) return false;
    if (enrollDepartmentId && course.department_id !== enrollDepartmentId) return false;
    return true;
  }), [courses, enrollFacultyId, enrollDepartmentId]);

  const openEnroll = () => {
    const course = courses.find((item) => item.id === student?.course_id);
    setSelectedCourseId(student?.course_id || '');
    setEnrollFacultyId(course?.departments?.faculty_id || '');
    setEnrollDepartmentId(course?.department_id || '');
    setEnrollModal(true);
  };

  const handleEnrollFaculty = (facultyId) => {
    setEnrollFacultyId(facultyId);
    setEnrollDepartmentId('');
    setSelectedCourseId('');
  };

  const handleEnrollDepartment = (departmentId) => {
    setEnrollDepartmentId(departmentId);
    setSelectedCourseId('');
  };

  const requestCourseSave = () => {
    if (!selectedCourseId) return toast.error('Select a course.');
    if (selectedCourseId === student?.course_id) return setEnrollModal(false);
    if (student?.course_id && registrations.length > 0) {
      setConfirmCourse(true);
      return;
    }
    saveCourse();
  };

  const saveCourse = async () => {
    if (!selectedCourseId) return;
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_set_student_course', {
        p_student_id: id,
        p_course_id: selectedCourseId,
      });
      if (error) throw error;
      toast.success(student?.course_id ? 'Course changed' : 'Student enrolled');
      setConfirmCourse(false);
      setEnrollModal(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to update enrollment.');
    } finally {
      setSaving(false);
    }
  };

  const saveRegistration = async (e) => {
    e.preventDefault();
    if (!selectedUnitId) return toast.error('Select a unit.');
    setSaving(true);
    try {
      const { error } = await supabase.from('registrations').insert({ student_id: id, unit_id: selectedUnitId });
      if (error) throw error;
      toast.success('Unit registered');
      setRegisterModal(false);
      setSelectedUnitId('');
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to register unit.');
    } finally {
      setSaving(false);
    }
  };

  const removeRegistration = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const { error } = await supabase.from('registrations').delete().eq('id', removeTarget.id);
      if (error) throw error;
      toast.success('Registration removed');
      setRemoveTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to remove registration.');
    } finally {
      setRemoving(false);
    }
  };

  const resetStudentPassword = async () => {
    setResetting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Missing session token.');
      const res = await fetch('/api/students/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ studentId: id }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Failed to reset password.');
      setResetPasswordData({
        name: payload.student?.full_name || student.full_name,
        email: payload.student?.email || student.email,
        password: payload.temporaryPassword,
      });
      setResetOpen(false);
      toast.success('Password reset');
    } catch (error) {
      toast.error(error.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  if (loading) return <TableSkeleton rows={6} cols={2} />;
  if (!student) return <EmptyState title="Student not found" description="The requested student could not be loaded." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Details"
        description="Manage student profile, course enrollment, and unit registrations."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setResetOpen(true)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Reset password</button>
            <button type="button" onClick={openEnroll} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">{student.course_id ? 'Change course' : 'Enroll in course'}</button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-4">
            <AvatarInitials name={student.full_name} className="h-12 w-12 text-base" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">{student.full_name}</h2>
              <p className="text-sm text-gray-500">{student.email}</p>
            </div>
          </div>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-gray-500">Student number</dt><dd className="font-medium text-gray-900">{student.student_number || '—'}</dd></div>
            <div><dt className="text-gray-500">Status</dt><dd><StatusBadge status={student.course_id ? 'active' : 'unenrolled'} label={student.course_id ? 'Active' : 'Unenrolled'} /></dd></div>
            <div><dt className="text-gray-500">Phone</dt><dd className="font-medium text-gray-900">{student.phone || '—'}</dd></div>
            <div><dt className="text-gray-500">Address</dt><dd className="font-medium text-gray-900">{student.address || '—'}</dd></div>
          </dl>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Enrollment</h2>
          {enrolledCourse ? (
            <div className="mt-4 rounded-lg bg-indigo-50 p-4">
              <p className="font-medium text-indigo-900">{enrolledCourse.code} — {enrolledCourse.name}</p>
              <p className="mt-1 text-sm text-indigo-700">
                {enrolledCourse.credits ?? student.course_credits ?? 0} credits
                {student.faculty_name ? ` · ${student.faculty_name} / ${student.department_code}` : ''}
              </p>
              <p className="mt-1 text-sm text-indigo-700">Enrolled {formatDate(student.enrolled_at)}</p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-gray-500">This student is not enrolled in a course.</p>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Registered units</h2>
            <p className="text-sm text-gray-500">Only units from the enrolled course can be registered.</p>
          </div>
          <button type="button" onClick={() => setRegisterModal(true)} disabled={!student.course_id} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">Register unit</button>
        </div>
        {registrations.length === 0 ? (
          <EmptyState title="No unit registrations" description={student.course_id ? 'Register this student to a unit in their course.' : 'Enroll the student in a course first.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600"><tr><th className="px-4 py-3 font-medium">Unit</th><th className="px-4 py-3 font-medium">Registered</th><th className="px-4 py-3 font-medium">Action</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {registrations.map((reg) => (
                  <tr key={reg.id}>
                    <td className="px-4 py-3 text-gray-900">{reg.units?.code} — {reg.units?.name}</td>
                    <td className="px-4 py-3 text-gray-500">{formatDate(reg.created_at)}</td>
                    <td className="px-4 py-3"><button type="button" onClick={() => setRemoveTarget(reg)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={enrollModal} title={student.course_id ? 'Change course' : 'Enroll in course'} onClose={() => !saving && setEnrollModal(false)}>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">College</label>
            <select value={enrollFacultyId} onChange={(e) => handleEnrollFaculty(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">Select college</option>
              {enrollFaculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
            <select
              value={enrollDepartmentId}
              onChange={(e) => handleEnrollDepartment(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
              disabled={!enrollFacultyId}
            >
              <option value="">{enrollFacultyId ? 'Select department' : 'Select college first'}</option>
              {filteredEnrollDepartments.map((department) => (
                <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
              disabled={!enrollDepartmentId}
            >
              <option value="">{enrollDepartmentId ? 'Select course' : 'Select department first'}</option>
              {filteredEnrollCourses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name} ({c.credits ?? 0} credits)</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setEnrollModal(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="button" onClick={requestCourseSave} disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmCourse}
        title="Change course"
        message="Changing this student's course will remove their registrations for units in the old course. Continue?"
        confirmLabel="Change course"
        danger
        loading={saving}
        onClose={() => !saving && setConfirmCourse(false)}
        onConfirm={saveCourse}
      />

      <Modal open={registerModal} title="Register unit" onClose={() => !saving && setRegisterModal(false)}>
        <form onSubmit={saveRegistration} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Unit</label>
            <select value={selectedUnitId} onChange={(e) => setSelectedUnitId(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
              <option value="">Select unit</option>
              {availableUnits.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
            </select>
            {availableUnits.length === 0 && <p className="mt-1 text-xs text-gray-500">No available units to register.</p>}
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRegisterModal(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || !selectedUnitId} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Register'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!removeTarget}
        title="Remove registration"
        message={`Remove ${removeTarget?.units?.name || 'this unit'} from the student's registrations?`}
        confirmLabel="Remove"
        danger
        loading={removing}
        onClose={() => !removing && setRemoveTarget(null)}
        onConfirm={removeRegistration}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset student password"
        message={`Reset the password for ${student.full_name}? Their current password will stop working immediately.`}
        confirmLabel="Reset password"
        danger
        loading={resetting}
        onClose={() => !resetting && setResetOpen(false)}
        onConfirm={resetStudentPassword}
      />

      <TempPasswordModal
        open={!!resetPasswordData}
        title="Student password reset"
        data={resetPasswordData}
        onClose={() => setResetPasswordData(null)}
      />
    </div>
  );
}
