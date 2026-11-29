import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardList, Pencil, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';
import { SEMESTERS, formatScore, gradeForScore } from '../../lib/grades.js';

const emptyEdit = { score: '', session: '', semester: 'First', published: false };

export default function AdminResultsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(emptyEdit);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('results_overview')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) toast.error(error.message);
    else setRows(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const courses = useMemo(() => {
    const map = new Map();
    for (const row of rows) map.set(row.course_id, { id: row.course_id, code: row.course_code, name: row.course_name });
    return [...map.values()].sort((a, b) => String(a.code).localeCompare(String(b.code)));
  }, [rows]);

  const sessions = useMemo(
    () => [...new Set(rows.map((row) => row.session).filter(Boolean))].sort().reverse(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (courseFilter && row.course_id !== courseFilter) return false;
      if (sessionFilter && row.session !== sessionFilter) return false;
      if (semesterFilter && row.semester !== semesterFilter) return false;
      if (!q) return true;
      return [row.student_name, row.student_email, row.student_number, row.course_code, row.course_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [rows, search, courseFilter, sessionFilter, semesterFilter]);

  const stats = useMemo(() => {
    const published = rows.filter((row) => row.published).length;
    const average = rows.length
      ? rows.reduce((sum, row) => sum + Number(row.score || 0), 0) / rows.length
      : 0;
    return {
      total: rows.length,
      published,
      drafts: rows.length - published,
      average,
    };
  }, [rows]);

  const openEdit = (row) => {
    setEditing(row);
    setEditForm({
      score: String(row.score ?? ''),
      session: row.session || '',
      semester: row.semester || 'First',
      published: !!row.published,
    });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing) return;
    const score = Number(editForm.score);
    const session = editForm.session.trim();
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return toast.error('Score must be between 0 and 100.');
    }
    if (!session) return toast.error('Session is required.');

    setSaving(true);
    try {
      const { error } = await supabase
        .from('results')
        .update({ score, session, semester: editForm.semester, published: editForm.published })
        .eq('id', editing.id);
      if (error) throw error;
      toast.success('Result updated');
      setEditing(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to update result.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (row) => {
    const { error } = await supabase
      .from('results')
      .update({ published: !row.published })
      .eq('id', row.id);
    if (error) toast.error(error.message);
    else {
      toast.success(row.published ? 'Result unpublished' : 'Result published');
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from('results').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      toast.success('Result deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to delete result.');
    } finally {
      setDeleting(false);
    }
  };

  const preview = gradeForScore(editForm.score);

  return (
    <div>
      <PageHeader
        title="Results"
        description="Oversight of all course results. Lecturers save drafts; admins review, edit, and publish."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total results', value: stats.total },
          { label: 'Published', value: stats.published },
          { label: 'Drafts', value: stats.drafts },
          { label: 'Average score', value: stats.total ? formatScore(stats.average) : '—' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="relative xl:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, email, or course"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All courses</option>
          {courses.map((course) => <option key={course.id} value={course.id}>{course.code} — {course.name}</option>)}
        </select>
        <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All sessions</option>
          {sessions.map((session) => <option key={session} value={session}>{session}</option>)}
        </select>
        <select value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All semesters</option>
          {SEMESTERS.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
        </select>
      </div>

      {loading ? <TableSkeleton cols={7} /> : filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={rows.length === 0 ? 'No results yet' : 'No matching results'}
          description={rows.length === 0 ? 'Results entered by lecturers will appear here for review.' : 'Try changing the filters or search term.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-5 py-3 font-medium">Student</th>
                <th className="px-5 py-3 font-medium">Course</th>
                <th className="px-5 py-3 font-medium">Session</th>
                <th className="px-5 py-3 font-medium">Semester</th>
                <th className="px-5 py-3 font-medium">Score</th>
                <th className="px-5 py-3 font-medium">Grade</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Updated</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((row) => {
                const grade = gradeForScore(row.score);
                return (
                  <tr key={row.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{row.student_name}</p>
                      <p className="text-xs text-gray-500">{row.student_number || row.student_email}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{row.course_code} — {row.course_name}</td>
                    <td className="px-5 py-3 text-gray-600">{row.session}</td>
                    <td className="px-5 py-3 text-gray-600">{row.semester}</td>
                    <td className="px-5 py-3 font-medium text-gray-900">{formatScore(row.score)}</td>
                    <td className="px-5 py-3 text-gray-700">{grade.grade}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={row.published ? 'published' : 'draft'} label={row.published ? 'Published' : 'Draft'} />
                    </td>
                    <td className="px-5 py-3 text-gray-500">{formatDate(row.updated_at)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600" title="Edit result">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => togglePublished(row)} className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50">
                          {row.published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(row)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title="Delete result">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editing} title="Edit result" onClose={() => !saving && setEditing(null)}>
        <form onSubmit={save} className="space-y-4">
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium text-gray-900">{editing?.student_name}</p>
            <p className="text-gray-500">{editing?.course_code} — {editing?.course_name}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Session</label>
              <input
                value={editForm.session}
                onChange={(e) => setEditForm((prev) => ({ ...prev, session: e.target.value }))}
                placeholder="2025/2026"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Semester</label>
              <select
                value={editForm.semester}
                onChange={(e) => setEditForm((prev) => ({ ...prev, semester: e.target.value }))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                {SEMESTERS.map((semester) => <option key={semester} value={semester}>{semester}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Score (0–100)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={editForm.score}
              onChange={(e) => setEditForm((prev) => ({ ...prev, score: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />
            <p className="mt-1 text-xs text-gray-500">Grade: {preview.grade} · Grade point: {preview.point}</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={editForm.published}
              onChange={(e) => setEditForm((prev) => ({ ...prev, published: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300"
            />
            Published (visible to the student)
          </label>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete result"
        message={`Delete the ${deleteTarget?.course_code || ''} result for ${deleteTarget?.student_name || 'this student'}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
