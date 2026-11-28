import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { faculty_id: '', code: '', name: '', description: '' };

function friendlyDeleteError(error) {
  const msg = error?.message || '';
  if (/foreign key|violat/i.test(msg)) {
    return 'Cannot delete this department because it has courses or lecturers. Remove or move them first.';
  }
  return msg || 'Failed to delete department.';
}

export default function AdminDepartmentsPage() {
  const [rows, setRows] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [facultyFilter, setFacultyFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [deptRes, facRes] = await Promise.all([
      supabase.from('departments').select('*, faculties(id, name)').order('name'),
      supabase.from('faculties').select('id, name').order('name'),
    ]);
    if (deptRes.error) toast.error(deptRes.error.message); else setRows(deptRes.data || []);
    if (facRes.error) toast.error(facRes.error.message); else setFaculties(facRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredRows = useMemo(
    () => rows.filter((row) => !facultyFilter || row.faculty_id === facultyFilter),
    [rows, facultyFilter],
  );

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      faculty_id: row.faculty_id || '',
      code: row.code || '',
      name: row.name || '',
      description: row.description || '',
    });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      faculty_id: form.faculty_id,
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
    };
    if (!payload.faculty_id) return toast.error('Select a faculty.');
    if (!payload.code || !payload.name) return toast.error('Code and name are required.');
    setSaving(true);
    try {
      const query = editing
        ? supabase.from('departments').update(payload).eq('id', editing.id)
        : supabase.from('departments').insert(payload);
      const { error } = await query;
      if (error) throw error;
      toast.success(editing ? 'Department updated' : 'Department created');
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save department.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('departments').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Department deleted');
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
        title="Departments"
        description="Departments belong to a faculty and contain courses."
        action={
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add department
          </button>
        }
      />

      <div className="mb-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <select value={facultyFilter} onChange={(e) => setFacultyFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-sm">
          <option value="">All faculties</option>
          {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
        </select>
      </div>

      {loading ? <TableSkeleton cols={4} /> : rows.length === 0 ? (
        <EmptyState
          title="No departments yet"
          description={faculties.length === 0 ? 'Create a faculty first, then add departments.' : 'Create a department to start adding courses.'}
          actionLabel={faculties.length === 0 ? undefined : 'Add department'}
          onAction={faculties.length === 0 ? undefined : openCreate}
        />
      ) : filteredRows.length === 0 ? (
        <EmptyState title="No departments found" description="This faculty has no departments yet." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Faculty</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">{row.code}</td>
                    <td className="px-4 py-3 text-gray-700">{row.name}</td>
                    <td className="px-4 py-3 text-gray-500">{row.faculties ? row.faculties.name : '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setDeleteTarget(row)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit department' : 'Add department'} onClose={() => !saving && setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Faculty</label>
            <select value={form.faculty_id} onChange={(e) => setForm({ ...form, faculty_id: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
              <option value="">Select faculty</option>
              {faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            {faculties.length === 0 && <p className="mt-1 text-xs text-red-600">Create a faculty before adding a department.</p>}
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
            <button type="submit" disabled={saving || faculties.length === 0} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete department"
        message={`Delete "${deleteTarget?.name}"? This is blocked if the department has courses.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
