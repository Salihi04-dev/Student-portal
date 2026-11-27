import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { department_id: '', code: '', name: '', credits: 3, description: '' };

function friendlyDeleteError(error) {
  const msg = error?.message || '';
  if (/foreign key|violat/i.test(msg)) {
    return 'Cannot delete this course because it has units or enrolled students. Remove or reassign them first.';
  }
  return msg || 'Failed to delete course.';
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [coursesRes, deptRes] = await Promise.all([
      supabase.from('courses').select('*, departments(id, code, name, faculties(id, code, name))').order('name'),
      supabase.from('departments').select('id, code, name, faculties(id, code, name)').order('name'),
    ]);
    if (coursesRes.error) toast.error(coursesRes.error.message); else setCourses(coursesRes.data || []);
    if (deptRes.error) toast.error(deptRes.error.message); else setDepartments(deptRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (course) => {
    setEditing(course);
    setForm({
      department_id: course.department_id || '',
      code: course.code || '',
      name: course.name || '',
      credits: course.credits ?? 3,
      description: course.description || '',
    });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    const credits = Number(form.credits);
    const payload = {
      department_id: form.department_id,
      code: form.code.trim(),
      name: form.name.trim(),
      credits,
      description: form.description.trim() || null,
    };
    if (!payload.department_id) return toast.error('Select a department.');
    if (!payload.code || !payload.name) return toast.error('Code and name are required.');
    if (!Number.isInteger(credits) || credits < 2) return toast.error('Credits must be a whole number of 2 or more.');
    setSaving(true);
    try {
      const query = editing
        ? supabase.from('courses').update(payload).eq('id', editing.id)
        : supabase.from('courses').insert(payload);
      const { error } = await query;
      if (error) throw error;
      toast.success(editing ? 'Course updated' : 'Course created');
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save course.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('courses').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Course deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(friendlyDeleteError(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Courses"
        description="Courses belong to a department and carry a credit value of 2 or more."
        action={
          <button type="button" onClick={openCreate} disabled={departments.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            <Plus className="h-4 w-4" /> Add course
          </button>
        }
      />

      {departments.length === 0 && !loading && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Every course must belong to a department. Create a faculty and a department first.
        </div>
      )}

      {loading ? <TableSkeleton cols={6} /> : courses.length === 0 ? (
        <EmptyState title="No courses yet" description="Create a department first, then add your first course." actionLabel={departments.length === 0 ? undefined : 'Add course'} onAction={departments.length === 0 ? undefined : openCreate} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Credits</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {courses.map((course) => (
                  <tr key={course.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">{course.code}</td>
                    <td className="px-4 py-3 text-gray-700">{course.name}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {course.departments
                        ? `${course.departments.faculties ? `${course.departments.faculties.code} / ` : ''}${course.departments.code} — ${course.departments.name}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{course.credits ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-500">{course.description || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => openEdit(course)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setDeleteTarget(course)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit course' : 'Add course'} onClose={() => !saving && setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
            <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.faculties ? `${d.faculties.code} / ` : ''}{d.code} — {d.name}
                </option>
              ))}
            </select>
            {departments.length === 0 && <p className="mt-1 text-xs text-red-600">Create a faculty and department first.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Code</label>
              <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Credits</label>
              <input type="number" min={2} step={1} value={form.credits} onChange={(e) => setForm({ ...form, credits: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={3} />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || departments.length === 0} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete course"
        message={`Delete "${deleteTarget?.name}"? This is blocked if the course has units or enrolled students.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
