import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Copy, Eye, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { PAGE_SIZE } from '../../lib/constants.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import TempPasswordModal from '../../components/common/TempPasswordModal.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { full_name: '', email: '', student_number: '', phone: '', address: '', faculty_id: '', department_id: '' };

export default function AdminStudentsPage() {
  const [rows, setRows] = useState([]);
  const [courses, setCourses] = useState([]);
  const [facultiesList, setFacultiesList] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [tempPassword, setTempPassword] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [resetPasswordData, setResetPasswordData] = useState(null);
  const debouncedSearch = useDebounce(search, 350);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const loadCourses = useCallback(async () => {
    const [facultyRes, departmentRes, courseRes] = await Promise.all([
      supabase.from('faculties').select('id, name').order('name'),
      supabase.from('departments').select('id, faculty_id, code, name').order('name'),
      supabase.from('courses').select('id, code, name, department_id').order('name'),
    ]);
    if (facultyRes.error) toast.error(facultyRes.error.message); else setFacultiesList(facultyRes.data || []);
    if (departmentRes.error) toast.error(departmentRes.error.message); else setDepartmentsList(departmentRes.data || []);
    if (courseRes.error) toast.error(courseRes.error.message); else setCourses(courseRes.data || []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);

    let courseStudentIds = null;
    if (courseFilter) {
      const { data: courseRegs, error: courseRegError } = await supabase
        .from('course_registrations')
        .select('student_id')
        .eq('course_id', courseFilter);
      if (courseRegError) {
        toast.error(courseRegError.message);
        setLoading(false);
        return;
      }
      courseStudentIds = [...new Set((courseRegs || []).map((row) => row.student_id))];
      if (courseStudentIds.length === 0) {
        setRows([]);
        setTotal(0);
        setLoading(false);
        return;
      }
    }

    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase
      .from('admin_students_overview')
      .select('*', { count: 'exact' })
      .order('full_name')
      .range(from, to);

    if (debouncedSearch.trim()) {
      const q = `%${debouncedSearch.trim()}%`;
      query = query.or(`full_name.ilike.${q},email.ilike.${q}`);
    }
    if (facultyFilter) query = query.eq('faculty_id', facultyFilter);
    if (departmentFilter) query = query.eq('department_id', departmentFilter);
    if (courseStudentIds) query = query.in('id', courseStudentIds);

    const { data, error, count } = await query;
    if (error) toast.error(error.message);
    else {
      setRows(data || []);
      setTotal(count || 0);
    }
    setLoading(false);
  }, [page, debouncedSearch, facultyFilter, departmentFilter, courseFilter]);

  useEffect(() => { loadCourses(); }, [loadCourses]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [debouncedSearch, facultyFilter, departmentFilter, courseFilter]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      full_name: row.full_name || '',
      email: row.email || '',
      student_number: row.student_number || '',
      phone: row.phone || '',
      address: row.address || '',
      faculty_id: row.faculty_id || '',
      department_id: row.department_id || '',
    });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const fullName = form.full_name.trim();
        if (!fullName) throw new Error('Full name is required.');
        const { error: profileError } = await supabase.from('profiles').update({ full_name: fullName }).eq('id', editing.id);
        if (profileError) throw profileError;
        const { error: studentError } = await supabase.from('students').update({
          student_number: form.student_number.trim() || null,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
        }).eq('id', editing.id);
        if (studentError) throw studentError;
        toast.success('Student updated');
      } else {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) throw new Error('Missing session token.');
        const res = await fetch('/api/students/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            student_number: form.student_number,
            phone: form.phone,
            address: form.address,
            department_id: form.department_id,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || 'Failed to create student.');
        setTempPassword({ name: payload.student?.full_name, email: payload.student?.email, password: payload.temporaryPassword });
        toast.success('Student created');
      }
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save student.');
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
      const res = await fetch('/api/students/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ studentId: deleteTarget.id }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Failed to delete student.');
      toast.success('Student deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to delete student.');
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

  const resetPassword = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Missing session token.');
      const res = await fetch('/api/students/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ studentId: resetTarget.id }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Failed to reset password.');
      setResetPasswordData({
        name: payload.student?.full_name || resetTarget.full_name,
        email: payload.student?.email || resetTarget.email,
        password: payload.temporaryPassword,
      });
      setResetTarget(null);
      toast.success('Password reset');
    } catch (error) {
      toast.error(error.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  const faculties = facultiesList;
  const departments = departmentsList;

  const filteredDepartments = useMemo(
    () => departments.filter((department) => !facultyFilter || department.faculty_id === facultyFilter),
    [departments, facultyFilter],
  );

  const formDepartments = useMemo(
    () => departments.filter((department) => !form.faculty_id || department.faculty_id === form.faculty_id),
    [departments, form.faculty_id],
  );

  const courseOptions = useMemo(() => {
    const departmentFaculty = new Map(departments.map((department) => [department.id, department.faculty_id]));
    return courses
      .filter((course) => {
        if (facultyFilter && departmentFaculty.get(course.department_id) !== facultyFilter) return false;
        if (departmentFilter && course.department_id !== departmentFilter) return false;
        return true;
      })
      .map((course) => ({ value: course.id, label: `${course.code} — ${course.name}` }));
  }, [courses, departments, facultyFilter, departmentFilter]);

  const handleFacultyFilter = (facultyId) => {
    setFacultyFilter(facultyId);
    setDepartmentFilter('');
    setCourseFilter('');
  };

  const handleDepartmentFilter = (departmentId) => {
    setDepartmentFilter(departmentId);
    setCourseFilter('');
  };

  return (
    <div>
      <PageHeader
        title="Students"
        description="Add, search, update, and manage student accounts."
        action={
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add student
          </button>
        }
      />

      <div className="mb-4 grid gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <select value={facultyFilter} onChange={(e) => handleFacultyFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All colleges</option>
          {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
        </select>
        <select value={departmentFilter} onChange={(e) => handleDepartmentFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All departments</option>
          {filteredDepartments.map((department) => (
            <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
          ))}
        </select>
        <select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All courses</option>
          {courseOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      {loading ? <TableSkeleton cols={5} /> : rows.length === 0 ? (
        <EmptyState title="No students found" description="Add a student or adjust your search/filter." actionLabel="Add student" onAction={openCreate} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Courses</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <AvatarInitials name={row.full_name} />
                        <div>
                          <p className="font-medium text-gray-900">{row.full_name}</p>
                          <p className="text-xs text-gray-500">{row.student_number || 'No student number'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{row.email}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {row.department_name ? (
                        <div>
                          <p className="font-medium text-gray-700">{row.department_code} — {row.department_name}</p>
                          <p className="text-xs text-gray-500">{row.faculty_name || 'No college'}</p>
                        </div>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{row.registered_courses ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge status={row.department_id ? 'active' : 'unenrolled'} label={row.department_id ? 'Active' : 'Unenrolled'} /></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Link to={`/admin/students/${row.id}`} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600" title="View"><Eye className="h-4 w-4" /></Link>
                        <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600" title="Edit"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setResetTarget(row)} className="rounded-lg p-2 text-gray-500 hover:bg-amber-50 hover:text-amber-600" title="Reset password"><KeyRound className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setDeleteTarget(row)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title="Delete"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit student' : 'Add student'} onClose={() => !saving && setModalOpen(false)} maxWidth="max-w-2xl">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50" required disabled={!!editing} />
            {editing && <p className="mt-1 text-xs text-gray-500">Email is read-only after creation.</p>}
          </div>
          {!editing && (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">College</label>
                <select
                  value={form.faculty_id}
                  onChange={(e) => setForm({ ...form, faculty_id: e.target.value, department_id: '' })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Select college</option>
                  {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
                <select
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
                  disabled={!form.faculty_id}
                >
                  <option value="">{form.faculty_id ? 'Select department' : 'Select college first'}</option>
                  {formDepartments.map((department) => (
                    <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Student number</label>
            <input value={form.student_number} onChange={(e) => setForm({ ...form, student_number: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          {!editing && <p className="sm:col-span-2 text-xs text-gray-500">A temporary password will be generated and shown once after creation. Selecting a department enrolls the student immediately; they can then register their own courses.</p>}
          <div className="sm:col-span-2 flex justify-end gap-3">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : editing ? 'Save changes' : 'Create student'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete student"
        message={`Delete ${deleteTarget?.full_name}? This removes their account and portal data.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <Modal open={!!tempPassword} title="Student created" onClose={() => setTempPassword(null)} maxWidth="max-w-md">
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

      <ConfirmDialog
        open={!!resetTarget}
        title="Reset student password"
        message={`Reset the password for ${resetTarget?.full_name}? Their current password will stop working immediately.`}
        confirmLabel="Reset password"
        danger
        loading={resetting}
        onClose={() => !resetting && setResetTarget(null)}
        onConfirm={resetPassword}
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
