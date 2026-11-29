import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import TempPasswordModal from '../../components/common/TempPasswordModal.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';
import { SEMESTERS, currentSession } from '../../lib/grades.js';

export default function AdminStudentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState(null);
  const [faculties, setFaculties] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [deptModal, setDeptModal] = useState(false);
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [confirmDepartment, setConfirmDepartment] = useState(false);

  const [courseModal, setCourseModal] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [regSession, setRegSession] = useState(currentSession());
  const [regSemester, setRegSemester] = useState('First');

  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetPasswordData, setResetPasswordData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [profileRes, facultyRes, departmentRes, courseRes, regRes] = await Promise.all([
      supabase.from('admin_students_overview').select('*').eq('id', id).maybeSingle(),
      supabase.from('faculties').select('id, name').order('name'),
      supabase.from('departments').select('id, faculty_id, code, name').order('name'),
      supabase.from('courses').select('id, department_id, code, name, credits').order('code'),
      supabase
        .from('course_registrations')
        .select('id, course_id, session, semester, created_at, courses(id, code, name, credits)')
        .eq('student_id', id)
        .order('session', { ascending: false })
        .order('semester', { ascending: true }),
    ]);

    if (profileRes.error) toast.error(profileRes.error.message);
    setStudent(profileRes.data || null);
    if (facultyRes.error) toast.error(facultyRes.error.message); else setFaculties(facultyRes.data || []);
    if (departmentRes.error) toast.error(departmentRes.error.message); else setDepartments(departmentRes.data || []);
    if (courseRes.error) toast.error(courseRes.error.message); else setCourses(courseRes.data || []);
    if (regRes.error) toast.error(regRes.error.message); else setRegistrations(regRes.data || []);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const filteredDepartments = useMemo(
    () => departments.filter((department) => !selectedFacultyId || department.faculty_id === selectedFacultyId),
    [departments, selectedFacultyId],
  );

  const departmentCourses = useMemo(
    () => courses.filter((course) => course.department_id === student?.department_id),
    [courses, student?.department_id],
  );

  const availableCourses = useMemo(() => {
    const cleanSession = regSession.trim();
    const registered = new Set(
      registrations
        .filter((row) => row.session === cleanSession && row.semester === regSemester)
        .map((row) => row.course_id),
    );
    return departmentCourses.filter((course) => !registered.has(course.id));
  }, [departmentCourses, registrations, regSession, regSemester]);

  const openDepartment = () => {
    setSelectedFacultyId(student?.faculty_id || '');
    setSelectedDepartmentId(student?.department_id || '');
    setDeptModal(true);
  };

  const requestDepartmentSave = () => {
    if (!selectedDepartmentId) return toast.error('Select a department.');
    if (selectedDepartmentId === student?.department_id) return setDeptModal(false);
    if (registrations.length > 0) {
      setConfirmDepartment(true);
      return;
    }
    saveDepartment();
  };

  const saveDepartment = async () => {
    if (!selectedDepartmentId) return;
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_set_student_department', {
        p_student_id: id,
        p_department_id: selectedDepartmentId,
      });
      if (error) throw error;
      toast.success(student?.department_id ? 'Department changed' : 'Student enrolled in department');
      setConfirmDepartment(false);
      setDeptModal(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to update department.');
    } finally {
      setSaving(false);
    }
  };

  const openCourseModal = () => {
    setSelectedCourseId('');
    setRegSession(currentSession());
    setRegSemester('First');
    setCourseModal(true);
  };

  const saveRegistration = async (e) => {
    e.preventDefault();
    const cleanSession = regSession.trim();
    if (!selectedCourseId) return toast.error('Select a course.');
    if (!cleanSession) return toast.error('Enter a session, for example 2025/2026.');
    setSaving(true);
    try {
      const { error } = await supabase.from('course_registrations').insert({
        student_id: id,
        course_id: selectedCourseId,
        session: cleanSession,
        semester: regSemester,
        registered_by: user?.id || null,
      });
      if (error) throw error;
      toast.success('Course registered');
      setCourseModal(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to register course.');
    } finally {
      setSaving(false);
    }
  };

  const removeRegistration = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const { error } = await supabase.from('course_registrations').delete().eq('id', removeTarget.id);
      if (error) throw error;
      toast.success('Course registration removed');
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
        description="Manage the student's department and the courses they are registered for."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setResetOpen(true)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Reset password</button>
            <button type="button" onClick={openDepartment} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">{student.department_id ? 'Change department' : 'Enroll in department'}</button>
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
            <div><dt className="text-gray-500">Status</dt><dd><StatusBadge status={student.department_id ? 'active' : 'unenrolled'} label={student.department_id ? 'Active' : 'Unenrolled'} /></dd></div>
            <div><dt className="text-gray-500">Phone</dt><dd className="font-medium text-gray-900">{student.phone || '—'}</dd></div>
            <div><dt className="text-gray-500">Address</dt><dd className="font-medium text-gray-900">{student.address || '—'}</dd></div>
          </dl>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Department</h2>
          {student.department_id ? (
            <div className="mt-4 rounded-lg bg-indigo-50 p-4">
              <p className="font-medium text-indigo-900">{student.department_code} — {student.department_name}</p>
              <p className="mt-1 text-sm text-indigo-700">{student.faculty_name || 'College not set'}</p>
              <p className="mt-1 text-sm text-indigo-700">Enrolled {formatDate(student.enrolled_at)}</p>
              <p className="mt-2 text-sm text-indigo-700">{student.registered_courses} registered course{student.registered_courses === 1 ? '' : 's'}</p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-gray-500">This student is not enrolled in a department.</p>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Registered courses</h2>
            <p className="text-sm text-gray-500">Students choose their own courses. Admins can override these selections.</p>
          </div>
          <button type="button" onClick={openCourseModal} disabled={!student.department_id} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">Register course</button>
        </div>
        {registrations.length === 0 ? (
          <EmptyState title="No registered courses" description={student.department_id ? 'Register the student for courses in their department.' : 'Enroll the student in a department first.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Credits</th>
                  <th className="px-4 py-3 font-medium">Session</th>
                  <th className="px-4 py-3 font-medium">Semester</th>
                  <th className="px-4 py-3 font-medium">Registered</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {registrations.map((reg) => (
                  <tr key={reg.id}>
                    <td className="px-4 py-3 text-gray-900">{reg.courses?.code} — {reg.courses?.name}</td>
                    <td className="px-4 py-3 text-gray-600">{reg.courses?.credits ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{reg.session}</td>
                    <td className="px-4 py-3 text-gray-600">{reg.semester}</td>
                    <td className="px-4 py-3 text-gray-500">{formatDate(reg.created_at)}</td>
                    <td className="px-4 py-3"><button type="button" onClick={() => setRemoveTarget(reg)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={deptModal} title={student.department_id ? 'Change department' : 'Enroll in department'} onClose={() => !saving && setDeptModal(false)}>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">College</label>
            <select value={selectedFacultyId} onChange={(e) => { setSelectedFacultyId(e.target.value); setSelectedDepartmentId(''); }} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">Select college</option>
              {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
            <select
              value={selectedDepartmentId}
              onChange={(e) => setSelectedDepartmentId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
              disabled={!selectedFacultyId}
            >
              <option value="">{selectedFacultyId ? 'Select department' : 'Select college first'}</option>
              {filteredDepartments.map((department) => (
                <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeptModal(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="button" onClick={requestDepartmentSave} disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDepartment}
        title="Change department"
        message="Changing this student's department removes any course registrations outside the new department. Continue?"
        confirmLabel="Change department"
        danger
        loading={saving}
        onClose={() => !saving && setConfirmDepartment(false)}
        onConfirm={saveDepartment}
      />

      <Modal open={courseModal} title="Register course" onClose={() => !saving && setCourseModal(false)}>
        <form onSubmit={saveRegistration} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
            <select value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
              <option value="">Select course</option>
              {availableCourses.map((course) => (
                <option key={course.id} value={course.id}>{course.code} — {course.name} ({course.credits ?? 0} credits)</option>
              ))}
            </select>
            {availableCourses.length === 0 && <p className="mt-1 text-xs text-gray-500">No available courses for this session and semester.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Session</label>
              <input value={regSession} onChange={(e) => setRegSession(e.target.value)} placeholder="2025/2026" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Semester</label>
              <select value={regSemester} onChange={(e) => setRegSemester(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                {SEMESTERS.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setCourseModal(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || !selectedCourseId} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Register'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!removeTarget}
        title="Remove course registration"
        message={`Remove ${removeTarget?.courses?.code || 'this course'} from the student's registrations?`}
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
