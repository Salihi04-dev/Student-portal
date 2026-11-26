import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { course_id: '', code: '', name: '', description: '' };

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
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [unitsRes, coursesRes] = await Promise.all([
      supabase.from('units').select('*, courses(id, code, name)').order('name'),
      supabase.from('courses').select('id, code, name').order('name'),
    ]);
    if (unitsRes.error) toast.error(unitsRes.error.message); else setUnits(unitsRes.data || []);
    if (coursesRes.error) toast.error(coursesRes.error.message); else setCourses(coursesRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (unit) => {
    setEditing(unit);
    setForm({ course_id: unit.course_id, code: unit.code || '', name: unit.name || '', description: unit.description || '' });
    setModalOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      course_id: form.course_id,
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,
    };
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

      {loading ? <TableSkeleton cols={5} /> : units.length === 0 ? (
        <EmptyState title="No units yet" description="Create a unit and assign it to a course." actionLabel="Add unit" onAction={openCreate} />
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
                {units.map((unit) => (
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
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
            <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required>
              <option value="">Select course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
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
