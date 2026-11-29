import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardList, Save, Users } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { SEMESTERS, currentSession, gradeForScore } from '../../lib/grades.js';

export default function LecturerResultsPage() {
  const { profile } = useAuth();
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [session, setSession] = useState(currentSession());
  const [semester, setSemester] = useState('First');
  const [students, setStudents] = useState([]);
  const [existing, setExisting] = useState({});
  const [scores, setScores] = useState({});
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    async function loadCourses() {
      setLoadingCourses(true);
      const { data, error } = await supabase
        .from('lecturer_courses')
        .select('course_id, courses(id, code, name, credits)')
        .eq('lecturer_id', profile.id)
        .order('course_id');
      if (error) toast.error(error.message);
      const list = (data || []).map((row) => row.courses).filter(Boolean);
      setCourses(list);
      setCourseId((prev) => prev || list[0]?.id || '');
      setLoadingCourses(false);
    }
    if (profile?.id) loadCourses();
  }, [profile?.id]);

  useEffect(() => {
    async function loadLatestSession() {
      const { data, error } = await supabase
        .from('results')
        .select('session')
        .order('session', { ascending: false })
        .limit(1);
      if (!error && data?.[0]?.session) setSession(data[0].session);
    }
    if (profile?.id) loadLatestSession();
  }, [profile?.id]);

  const loadSheet = useCallback(async () => {
    const cleanSession = session.trim();
    if (!courseId || !cleanSession) {
      setStudents([]);
      setExisting({});
      setScores({});
      return;
    }

    setLoadingSheet(true);
    const [studentRes, resultRes] = await Promise.all([
      supabase
        .from('lecturer_students_overview')
        .select('student_id, full_name, email, student_number')
        .eq('course_id', courseId)
        .eq('session', cleanSession)
        .eq('semester', semester)
        .order('full_name'),
      supabase
        .from('results')
        .select('id, student_id, score, published')
        .eq('course_id', courseId)
        .eq('session', cleanSession)
        .eq('semester', semester),
    ]);

    if (studentRes.error) toast.error(studentRes.error.message);
    else setStudents(studentRes.data || []);

    if (resultRes.error) {
      toast.error(resultRes.error.message);
      setExisting({});
      setScores({});
    } else {
      const map = {};
      const scoreMap = {};
      for (const row of resultRes.data || []) {
        map[row.student_id] = row;
        scoreMap[row.student_id] = String(row.score ?? '');
      }
      setExisting(map);
      setScores(scoreMap);
    }
    setLoadingSheet(false);
  }, [courseId, session, semester]);

  useEffect(() => { loadSheet(); }, [loadSheet, reloadToken]);

  const stats = useMemo(() => {
    const entered = students.filter((student) => String(scores[student.student_id] ?? '').trim() !== '').length;
    const published = students.filter((student) => existing[student.student_id]?.published).length;
    return {
      enrolled: students.length,
      entered,
      published,
      drafts: Math.max(0, entered - published),
    };
  }, [students, scores, existing]);

  const save = async () => {
    const cleanSession = session.trim();
    if (!courseId) return toast.error('Select a course first.');
    if (!cleanSession) return toast.error('Enter a session, for example 2025/2026.');

    const payload = students
      .filter((student) => !existing[student.student_id]?.published)
      .map((student) => ({ student, value: String(scores[student.student_id] ?? '').trim() }))
      .filter(({ value }) => value !== '')
      .map(({ student, value }) => ({
        student_id: student.student_id,
        course_id: courseId,
        session: cleanSession,
        semester,
        score: Number(value),
        created_by: profile.id,
      }));

    if (payload.length === 0) {
      return toast.error('Enter at least one score to save.');
    }

    const invalid = payload.find((row) => !Number.isFinite(row.score) || row.score < 0 || row.score > 100);
    if (invalid) return toast.error('Scores must be between 0 and 100.');

    setSaving(true);
    try {
      const { error } = await supabase
        .from('results')
        .upsert(payload, { onConflict: 'student_id,course_id,session,semester' });
      if (error) throw error;
      toast.success('Draft results saved');
      setReloadToken((token) => token + 1);
    } catch (error) {
      toast.error(error.message || 'Failed to save results.');
    } finally {
      setSaving(false);
    }
  };

  const selectedCourse = courses.find((course) => course.id === courseId);

  return (
    <div>
      <PageHeader
        title="Results"
        description="Enter scores for students in your assigned courses. Saved results stay as drafts until an administrator publishes them."
        action={
          <button
            type="button"
            onClick={save}
            disabled={saving || !courseId || students.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save drafts'}
          </button>
        }
      />

      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Course</label>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              disabled={loadingCourses}
            >
              <option value="">{loadingCourses ? 'Loading courses...' : courses.length ? 'Select course' : 'No courses assigned'}</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>{course.code} — {course.name} ({course.credits} credits)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Session</label>
            <input
              value={session}
              onChange={(e) => setSession(e.target.value)}
              placeholder="2025/2026"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Semester</label>
            <select value={semester} onChange={(e) => setSemester(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
              {SEMESTERS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Enrolled students', value: stats.enrolled },
          { label: 'Scores entered', value: stats.entered },
          { label: 'Published', value: stats.published },
          { label: 'Drafts', value: stats.drafts },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      {!loadingCourses && courses.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No courses assigned" description="An administrator must assign you to a course before you can enter results." />
      ) : loadingSheet ? (
        <TableSkeleton cols={5} />
      ) : !courseId ? (
        <EmptyState icon={ClipboardList} title="Select a course" description="Choose one of your assigned courses to enter results." />
      ) : students.length === 0 ? (
        <EmptyState icon={Users} title="No enrolled students" description="No students are currently enrolled in this course." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-gray-900">{selectedCourse?.code} — {selectedCourse?.name}</h2>
              <p className="text-xs text-gray-500">{session.trim() || '—'} · {semester} semester</p>
            </div>
            <p className="text-xs text-gray-500">Published results are locked. Ask an admin to unpublish them if a correction is needed.</p>
          </div>
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-5 py-3 font-medium">Student</th>
                <th className="px-5 py-3 font-medium">Student number</th>
                <th className="px-5 py-3 font-medium">Score (0–100)</th>
                <th className="px-5 py-3 font-medium">Grade</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {students.map((student) => {
                const result = existing[student.student_id];
                const value = scores[student.student_id] ?? '';
                const grade = gradeForScore(value);
                return (
                  <tr key={student.student_id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{student.full_name}</p>
                      <p className="text-xs text-gray-500">{student.email}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{student.student_number || '—'}</td>
                    <td className="px-5 py-3">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={value}
                        onChange={(e) => setScores((prev) => ({ ...prev, [student.student_id]: e.target.value }))}
                        disabled={!!result?.published}
                        placeholder="—"
                        className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100 disabled:text-gray-500"
                      />
                    </td>
                    <td className="px-5 py-3 text-gray-700">{String(value).trim() === '' ? '—' : `${grade.grade} (${grade.point})`}</td>
                    <td className="px-5 py-3">
                      {result?.published ? (
                        <StatusBadge status="published" label="Published" />
                      ) : result ? (
                        <StatusBadge status="draft" label="Draft" />
                      ) : (
                        <span className="text-xs text-gray-400">Not entered</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
            <span>GPA is calculated from course credits and grade points after publishing.</span>
            <span>{stats.entered} of {stats.enrolled} students have a score for this semester.</span>
          </div>
        </div>
      )}
    </div>
  );
}
