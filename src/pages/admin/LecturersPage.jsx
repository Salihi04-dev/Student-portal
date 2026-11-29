import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import useAcademicHierarchy from '../../hooks/useAcademicHierarchy.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = {
  full_name: '',
  email: '',
  faculty_id: '',
  department_id: '',
  course_ids: [],
};

function getMembership(row) {
  const value = row?.lecturer_profiles;
  return Array.isArray(value) ? value[0] : value;
}

const lecturerSelect = `
  id,
  full_name,
  email,
  must_change_password,
  lecturer_profiles(faculty_id, department_id, faculties(id, name), departments(id, code, name)),
  lecturer_courses(course_id, courses(id, code, name, department_id))
`;

const lecturerSelectWithoutMembership = `
  id,
  full_name,
  email,
  must_change_password,
  lecturer_courses(course_id, courses(id, code, name, department_id))
`;

export default function AdminLecturersPage() {
  const {
    faculties,
    departments,
    loading: hierarchyLoading,
    departmentsFor,
    coursesFor,
  } = useAcademicHierarchy();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [facultyFilter, setFacultyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [tempPassword, setTempPassword] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    let response = await supabase
      .from('profiles')
      .select(lecturerSelect)
      .eq('role', 'lecturer')
      .order('full_name');

    // Gracefully handle databases where migration 0010 has not been applied yet.
    if (response.error) {
      response = await supabase
        .from('profiles')
        .select(lecturerSelectWithoutMembership)
        .eq('role', 'lecturer')
        .order('full_name');
    }

    if (response.error) toast.error(response.error.message);
    else setRows(response.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const rowsWithMembership = useMemo(() => rows.map((row) => {
    const membership = getMembership(row);
    const firstCourse = row.lecturer_courses?.[0]?.courses;
    const departmentId = membership?.department_id || firstCourse?.department_id || '';
    const department = departments.find((item) => item.id === departmentId);
    const facultyId = membership?.faculty_id || department?.faculty_id || '';
    const faculty = faculties.find((item) => item.id === facultyId);

    return {
      ...row,
      resolved: {
        faculty_id: facultyId,
        department_id: departmentId,
        faculty_name: membership?.faculties?.name || faculty?.name || '',
        department_label: membership?.departments
          ? `${membership.departments.code} — ${membership.departments.name}`
          : department
            ? `${department.code} — ${department.name}`
            : '',
      },
    };
  }), [rows, departments, faculties]);

  const filteredRows = useMemo(() => rowsWithMembership.filter((row) => {
    if (facultyFilter && row.resolved.faculty_id !== facultyFilter) return false;
    if (departmentFilter && row.resolved.department_id !== departmentFilter) return false;
    return true;
  }), [rowsWithMembership, facultyFilter, departmentFilter]);

  const formDepartments = departmentsFor(form.faculty_id);
  const formCourses = coursesFor({ departmentId: form.department_id });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (row) => {
    const membership = getMembership(row);
    const firstCourse = row.lecturer_courses?.[0]?.courses;
    const departmentId = membership?.department_id || firstCourse?.department_id || '';
    const facultyId = membership?.faculty_id
      || departments.find((department) => department.id === departmentId)?.faculty_id
      || '';

    const assignedCourseIds = (row.lecturer_courses || []).map((assignment) => assignment.course_id);
    const allowedCourseIds = departmentId
      ? new Set(coursesFor({ departmentId }).map((course) => course.id))
      : null;

    setEditing(row);
    setForm({
      full_name: row.full_name || '',
      email: row.email || '',
      faculty_id: facultyId,
      department_id: departmentId,
      course_ids: allowedCourseIds
        ? assignedCourseIds.filter((courseId) => allowedCourseIds.has(courseId))
        : assignedCourseIds,
    });
    setModalOpen(true);
  };

  const handleFacultyChange = (facultyId) => {
    setForm((prev) => ({
      ...prev,
      faculty_id: facultyId,
      department_id: '',
      course_ids: [],
    }));
  };

  const handleDepartmentChange = (departmentId) => {
    setForm((prev) => ({
      ...prev,
      department_id: departmentId,
      course_ids: [],
    }));
  };

  const handleFacultyFilter = (facultyId) => {
    setFacultyFilter(facultyId);
    setDepartmentFilter('');
  };

  const toggleCourse = (courseId) => {
    setForm((prev) => ({
      ...prev,
      course_ids: prev.course_ids.includes(courseId)
        ? prev.course_ids.filter((id) => id !== courseId)
        : [...prev.course_ids, courseId],
    }));
  };

  const save = async (e) => {
    e.preventDefault();
    const fullName = form.full_name.trim();
    const email = form.email.trim().toLowerCase();
    if (!fullName) return toast.error('Full name is required.');
    if (!form.faculty_id) return toast.error('Select a college.');
    if (!form.department_id) return toast.error('Select a department.');

    const allowedCourseIds = new Set(formCourses.map((course) => course.id));
    if (form.course_ids.some((courseId) => !allowedCourseIds.has(courseId))) {
      return toast.error('Every selected course must belong to the selected department.');
    }

    setSaving(true);
    try {
      if (editing) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ full_name: fullName })
          .eq('id', editing.id);
        if (profileError) throw profileError;

        const { error: membershipError } = await supabase
          .from('lecturer_profiles')
          .upsert({
            lecturer_id: editing.id,
            faculty_id: form.faculty_id,
            department_id: form.department_id,
          }, { onConflict: 'lecturer_id' });
        if (membershipError) throw membershipError;

        const currentIds = new Set((editing.lecturer_courses || []).map((assignment) => assignment.course_id));
        const nextIds = new Set(form.course_ids);
        const toAdd = [...nextIds].filter((id) => !currentIds.has(id));
        const toRemove = [...currentIds].filter((id) => !nextIds.has(id));

        if (toRemove.length) {
          const { error } = await supabase
            .from('lecturer_courses')
            .delete()
            .eq('lecturer_id', editing.id)
            .in('course_id', toRemove);
          if (error) throw error;
        }
        if (toAdd.length) {
          const { error } = await supabase
            .from('lecturer_courses')
            .insert(toAdd.map((courseId) => ({ lecturer_id: editing.id, course_id: courseId })));
          if (error) throw error;
        }
        toast.success('Lecturer updated');
      } else {
        if (!email) throw new Error('Email is required.');
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) throw new Error('Missing session token.');
        const res = await fetch('/api/lecturers/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            full_name: fullName,
            email,
            faculty_id: form.faculty_id,
            department_id: form.department_id,
            course_ids: form.course_ids,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || 'Failed to create lecturer.');
        setTempPassword({
          name: payload.lecturer?.full_name,
          email: payload.lecturer?.email,
          password: payload.temporaryPassword,
        });
        toast.success('Lecturer created');
      }
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save lecturer.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Missing session token.');
      const res = await fetch('/api/lecturers/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ lecturerId: deleteTarget.id }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Failed to delete lecturer.');
      toast.success('Lecturer deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to delete lecturer.');
    } finally {
      setDeleting(false);
    }
  };

  const copyTempPassword = async () => {
    if (!tempPassword?.password) return;
    try {
      await navigator.clipboard.writeText(tempPassword.password);
      toast.success('Temporary password copied');
    } catch {
      toast.error('Copy failed. Please copy it manually.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Lecturers"
        description="Add lecturers to a college and department, then assign the courses they teach."
        action={
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add lecturer
          </button>
        }
      />

      <div className="mb-4 grid gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-2">
        <select
          value={facultyFilter}
          onChange={(e) => handleFacultyFilter(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All colleges</option>
          {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
        </select>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All departments</option>
          {departmentsFor(facultyFilter).map((department) => (
            <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
          ))}
        </select>
      </div>

      {loading || hierarchyLoading ? <TableSkeleton cols={5} /> : rows.length === 0 ? (
        <EmptyState title="No lecturers yet" description="Add a lecturer and assign them to a college, department, and courses." actionLabel="Add lecturer" onAction={openCreate} />
      ) : filteredRows.length === 0 ? (
        <EmptyState title="No lecturers found" description="No lecturers match the selected college and department." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Lecturer</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">College / Department</th>
                  <th className="px-4 py-3 font-medium">Assigned courses</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRows.map((row) => {
                  const assignments = row.lecturer_courses || [];
                  return (
                    <tr key={row.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <AvatarInitials name={row.full_name} />
                          <div>
                            <p className="font-medium text-gray-900">{row.full_name}</p>
                            <p className="text-xs text-gray-500">{row.must_change_password ? 'Temporary password pending' : 'Active'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{row.email}</td>
                      <td className="px-4 py-3 text-gray-600">
                        {row.resolved.faculty_name || row.resolved.department_label ? (
                          <div>
                            <p className="font-medium text-gray-700">{row.resolved.faculty_name || '—'}</p>
                            <p className="text-xs text-gray-500">{row.resolved.department_label || 'No department'}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Not assigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {assignments.length === 0 ? (
                          <span className="text-xs text-gray-400">No courses assigned</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {assignments.map((assignment) => (
                              <span key={assignment.course_id} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                                {assignment.courses?.code || 'Course'}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600" title="Edit"><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => setDeleteTarget(row)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title="Delete"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit lecturer' : 'Add lecturer'} onClose={() => !saving && setModalOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50" required disabled={!!editing} />
            {editing && <p className="mt-1 text-xs text-gray-500">Email is read-only after creation.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">College</label>
              <select
                value={form.faculty_id}
                onChange={(e) => handleFacultyChange(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                required
              >
                <option value="">Select college</option>
                {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
              </select>
              {faculties.length === 0 && <p className="mt-1 text-xs text-red-600">Create a college first.</p>}
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
              <select
                value={form.department_id}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
                required
                disabled={!form.faculty_id}
              >
                <option value="">{form.faculty_id ? 'Select department' : 'Select college first'}</option>
                {formDepartments.map((department) => (
                  <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
                ))}
              </select>
              {form.faculty_id && formDepartments.length === 0 && <p className="mt-1 text-xs text-red-600">This college has no departments yet.</p>}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-gray-700">Assigned courses</p>
              <span className="text-xs text-gray-500">{form.course_ids.length} selected</span>
            </div>
            {!form.department_id ? (
              <p className="rounded-lg border border-dashed border-gray-200 px-3 py-3 text-xs text-gray-500">Select a college and department to see its courses.</p>
            ) : formCourses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-200 px-3 py-3 text-xs text-gray-500">This department has no courses yet.</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3">
                {formCourses.map((course) => (
                  <label key={course.id} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={form.course_ids.includes(course.id)}
                      onChange={() => toggleCourse(course.id)}
                      className="h-4 w-4 rounded border-gray-300 text-indigo-600"
                    />
                    {course.code} — {course.name}
                  </label>
                ))}
              </div>
            )}
          </div>
          {!editing && <p className="text-xs text-gray-500">A temporary password will be generated and shown once after creation.</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || faculties.length === 0} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Save changes' : 'Create lecturer'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete lecturer"
        message={`Delete ${deleteTarget?.full_name}? This removes their account and course assignments.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <Modal open={!!tempPassword} title="Lecturer created" onClose={() => setTempPassword(null)} maxWidth="max-w-md">
        <p className="text-sm text-gray-600">Copy this temporary password now. It will not be shown again.</p>
        <div className="mt-4 rounded-lg bg-gray-50 p-4 text-sm">
          <p><span className="font-medium text-gray-700">Name:</span> {tempPassword?.name}</p>
          <p><span className="font-medium text-gray-700">Email:</span> {tempPassword?.email}</p>
          <p className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2 font-mono text-sm text-gray-900">
            <span>{tempPassword?.password}</span>
            <button type="button" onClick={copyTempPassword} className="inline-flex items-center gap-1 rounded-md text-indigo-600 hover:text-indigo-700"><Copy className="h-4 w-4" />Copy</button>
          </p>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={() => setTempPassword(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Done</button>
        </div>
      </Modal>
    </div>
  );
}
