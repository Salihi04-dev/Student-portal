import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

const emptyForm = { title: '', body: '', audience: 'everyone', faculty_id: '', department_id: '', course_id: '' };

const audienceLabels = {
  everyone: 'Everyone',
  students: 'Students',
  lecturers: 'Lecturers (internal memo)',
};

function badgeFor(item) {
  if (item.audience === 'lecturers') return { status: 'lecturers', label: 'Internal memo' };
  if (item.course_id) return { status: 'course', label: `${item.courses?.code || 'Course'} · Students` };
  if (item.audience === 'students') return { status: 'students', label: 'All students' };
  return { status: 'everyone', label: 'Everyone' };
}

export default function AdminAnnouncementsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [faculties, setFaculties] = useState([]);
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
    const [annRes, courseRes, facultyRes, departmentRes] = await Promise.all([
      supabase.from('announcements').select('*, courses(id, code, name, department_id)').order('created_at', { ascending: false }),
      supabase.from('courses').select('id, code, name, department_id, departments(id, faculty_id, code, name, faculties(id, name))').order('name'),
      supabase.from('faculties').select('id, name').order('name'),
      supabase.from('departments').select('id, faculty_id, code, name').order('name'),
    ]);
    if (annRes.error) toast.error(annRes.error.message); else setItems(annRes.data || []);
    if (courseRes.error) toast.error(courseRes.error.message); else setCourses(courseRes.data || []);
    if (facultyRes.error) toast.error(facultyRes.error.message); else setFaculties(facultyRes.data || []);
    if (departmentRes.error) toast.error(departmentRes.error.message); else setDepartments(departmentRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const formDepartments = useMemo(
    () => departments.filter((department) => department.faculty_id === form.faculty_id),
    [departments, form.faculty_id],
  );

  const formCourses = useMemo(() => courses.filter((course) => {
    if (form.faculty_id && course.departments?.faculty_id !== form.faculty_id) return false;
    if (form.department_id && course.department_id !== form.department_id) return false;
    return true;
  }), [courses, form.faculty_id, form.department_id]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (item) => {
    const departmentId = item.courses?.department_id || '';
    const facultyId = departments.find((department) => department.id === departmentId)?.faculty_id || '';
    setEditing(item);
    setForm({
      title: item.title || '',
      body: item.body || '',
      audience: item.audience || (item.course_id ? 'students' : 'everyone'),
      faculty_id: facultyId,
      department_id: departmentId,
      course_id: item.course_id || '',
    });
    setModalOpen(true);
  };

  const handleAudienceChange = (audience) => {
    setForm((prev) => ({
      ...prev,
      audience,
      faculty_id: audience === 'students' ? prev.faculty_id : '',
      department_id: audience === 'students' ? prev.department_id : '',
      course_id: audience === 'students' ? prev.course_id : '',
    }));
  };

  const handleFacultyChange = (facultyId) => {
    setForm((prev) => ({
      ...prev,
      faculty_id: facultyId,
      department_id: '',
      course_id: '',
    }));
  };

  const handleDepartmentChange = (departmentId) => {
    setForm((prev) => ({
      ...prev,
      department_id: departmentId,
      course_id: '',
    }));
  };

  const save = async (e) => {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      body: form.body.trim(),
      audience: form.audience,
      course_id: form.audience === 'students' ? (form.course_id || null) : null,
      created_by: editing?.created_by || user?.id || null,
    };
    if (!payload.title || !payload.body) return toast.error('Title and body are required.');
    setSaving(true);
    try {
      const query = editing
        ? supabase.from('announcements').update({
          title: payload.title,
          body: payload.body,
          audience: payload.audience,
          course_id: payload.course_id,
        }).eq('id', editing.id)
        : supabase.from('announcements').insert(payload);
      const { error } = await query;
      if (error) throw error;
      toast.success(editing ? 'Announcement updated' : 'Announcement created');
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to save announcement.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('announcements').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Announcement deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to delete announcement.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Announcements"
        description="Create announcements for everyone, students, or lecturers. Course targeting reaches students registered for that course."
        action={
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> New announcement
          </button>
        }
      />

      {loading ? <TableSkeleton cols={4} /> : items.length === 0 ? (
        <EmptyState icon={Megaphone} title="No announcements" description="Create an announcement for everyone, all students, lecturers, or a specific course." actionLabel="New announcement" onAction={openCreate} />
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const badge = badgeFor(item);
            return (
              <div key={item.id} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-gray-900">{item.title}</h3>
                      <StatusBadge status={badge.status} label={badge.label} />
                    </div>
                    <p className="mt-1 text-sm text-gray-600 whitespace-pre-wrap">{item.body}</p>
                    <p className="mt-2 text-xs text-gray-400">{formatDate(item.created_at)}{item.updated_at !== item.created_at ? ` · updated ${formatDate(item.updated_at)}` : ''}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => openEdit(item)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600"><Pencil className="h-4 w-4" /></button>
                    <button type="button" onClick={() => setDeleteTarget(item)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit announcement' : 'New announcement'} onClose={() => !saving && setModalOpen(false)}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Title</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Audience</label>
            <select value={form.audience} onChange={(e) => handleAudienceChange(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              {Object.entries(audienceLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              {form.audience === 'lecturers'
                ? 'Internal memos appear only in the lecturer portal.'
                : form.audience === 'students'
                  ? 'Student announcements can target everyone or a specific course.'
                  : 'Everyone notices appear for both students and lecturers.'}
            </p>
          </div>
          {form.audience === 'students' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">College</label>
                  <select value={form.faculty_id} onChange={(e) => handleFacultyChange(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="">All colleges</option>
                    {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Department</label>
                  <select
                    value={form.department_id}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50"
                    disabled={!form.faculty_id}
                  >
                    <option value="">{form.faculty_id ? 'All departments' : 'Select college first'}</option>
                    {formDepartments.map((department) => (
                      <option key={department.id} value={department.id}>{department.code} — {department.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Target course</label>
                <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                  <option value="">All students</option>
                  {formCourses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
                </select>
                <p className="mt-1 text-xs text-gray-500">Leave as “All students” to send to every student.</p>
              </div>
            </>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Message</label>
            <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={5} required />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete announcement"
        message={`Delete "${deleteTarget?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
