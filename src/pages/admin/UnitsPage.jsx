import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { faculty_id: '', department_id: '', course_id: '', code: '', name: '', description: '' };

function friendlyDeleteError(error) {
  const msg = error?.message || '';
  if (/foreign key|violat/i.test(msg)) {
    return 'Cannot delete this unit because students are registered to it. Remove registrations first.';
  }
  return msg || 'Failed to delete unit.';
}

export default function AdminUnitsPage() {
  const [units, setUnits] = useState([]);
  const [courses, setCourses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [facultyFilter, setFacultyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [unitsRes, coursesRes, departmentRes, facultyRes] = await Promise.all([
      supabase.from('units').select('*, courses(id, code, name, department_id, departments(id, faculty_id, faculties(id, name)))').order('name'),
      supabase.from('courses').select('id, code, name, department_id').order('name'),
      supabase.from('departments').select('id, faculty_id, code, name').order('name'),
      supabase.from('faculties').select('id, name').order('name'),
    ]);
    if (unitsRes.error) toast.error(unitsRes.error.message); else setUnits(unitsRes.data || []);
    if (coursesRes.error) toast.error(coursesRes.error.message); else setCourses(coursesRes.data || []);
    if (departmentRes.error) toast.error(departmentRes.error.message); else setDepartments(departmentRes.data || []);
    if (facultyRes.error) toast.error(facultyRes.error.message); else setFaculties(facultyRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const formDepartments = useMemo(
    () => departments.filter((department) => department.faculty_id === form.faculty_id),
    [departments, form.faculty_id],
  );

  const formCourses = useMemo(
    () => courses.filter((course) => course.department_id === form.department_id),
    [courses, form.department_id],
  );

  const filterDepartments = useMemo(
    () => departments.filter((department) => !facultyFilter || department.faculty_id === facultyFilter),
    [departments, facultyFilter],
  );

  const visibleUnits = useMemo(() => units.filter((unit) => {
    if (facultyFilter && unit.courses?.departments?.faculty_id !== facultyFilter) return false;
    if (departmentFilter && unit.courses?.department_id !== departmentFilter) return false;
    return true;
  }), [units, facultyFilter, departmentFilter]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (unit) => {
    const course = unit.courses;
    const departmentId = course?.department_id || '';
    const facultyId = course?.departments?.faculty_id
      || departments.find((department) => department.id === departmentId)?.faculty_id
      || '';
    setEditing(unit);
    setForm({
      faculty_id: facultyId,
      department_id: departmentId,
      course_id: unit.course_id,
      code: unit.code || '',
      name: unit.name || '',
      description: unit.description || '',
    });
    setModalOpen(true);
  };

  const handleFacultyChange = (facultyId) => {
    setForm((prev) => ({ ...prev, faculty_id: facultyId, department_id: '', course_id: '' }));
  };

  const handleDepartmentChange = (departmentId) => {
    setForm((prev) => ({ ...prev, department_id: departmentId, course_id: '' }));
  };

  const handleFacultyFilter = (facultyId) => {
    setFacultyFilter(facultyId);
    setDepartmentFilter('');
  };

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      course_id: form.course_id,
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
    };
    if (!form.faculty_id) return toast.error('Select a faculty.');
    if (!form.department_id) return toast.error('Select a department.');
    if (!payload.course_id || !payload.code || !payload.name) return toast.error('Course, code, and name are required.');
    setSaving(true);
    try {
      const query = editing ? supabase.from('units').update(payload).eq('id', editing.id) : supabase.from('units').insert(payload);
      const { error } = await query;
      if (error) throw error;
      toast.success(editing ? 'Unit updated' : 'Unit created');
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save unit.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('units').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Unit deleted');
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
        title="Units"
        description="Manage units and assign them to courses."
        action={
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add unit
          </button>
        }
      />

      <div className="mb-4 grid gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:grid-cols-2">
        <select value={facultyFilter} onChange={(e) => handleFacultyFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All faculties</option>
          {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
        </select>
        <select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All departments</option>
          {filterDepartments.map((department) => (
            <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
          ))}
        </select>
      </div>

      {loading ? <TableSkeleton cols={5} /> : units.length === 0 ? (
        <EmptyState title="No units yet" description="Create a unit and assign it to a course." actionLabel="Add unit" onAction={openCreate} />
      ) : visibleUnits.length === 0 ? (
        <EmptyState title="No units found" description="No units match the selected faculty and department." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleUnits.map((unit) => (
                  <tr key={unit.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">{unit.code}</td>
                    <td className="px-4 py-3 text-gray-700">{unit.name}</td>
                    <td className="px-4 py-3 text-gray-500">{unit.courses ? `${unit.courses.code} — ${unit.courses.name}` : '—'}</td>
                    <td className="px-4 py-3 text-gray-500">{unit.description || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => openEdit(unit)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setDeleteTarget(unit)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit unit' : 'Add unit'} onClose={() => !saving && setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Faculty</label>
              <select value={form.faculty_id} onChange={(e) => handleFacultyChange(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
                <option value="">Select faculty</option>
                {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
              </select>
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
                <option value="">{form.faculty_id ? 'Select department' : 'Select faculty first'}</option>
                {formDepartments.map((department) => (
                  <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
            <select
              value={form.course_id}
              onChange={(e) => setForm({ ...form, course_id: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
              required
              disabled={!form.department_id}
            >
              <option value="">{form.department_id ? 'Select course' : 'Select department first'}</option>
              {formCourses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Code</label>
            <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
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
            <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete unit"
        message={`Delete "${deleteTarget?.name}"? This is blocked if students are registered to it.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
