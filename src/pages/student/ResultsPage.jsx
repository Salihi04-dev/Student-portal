import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BarChart3, GraduationCap } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { computeGpa, formatGpa, formatScore, gradeForScore, resultKey, sortSemesters } from '../../lib/grades.js';

export default function StudentResultsPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data, error } = await supabase
        .from('results_overview')
        .select('id, session, semester, score, course_code, course_name, course_credits, published')
        .eq('student_id', profile.id)
        .eq('published', true)
        .order('session', { ascending: false });
      if (error) toast.error(error.message);
      else setRows(data || []);
      setLoading(false);
    }
    if (profile?.id) load();
  }, [profile?.id]);

  const enriched = useMemo(
    () => rows.map((row) => {
      const grade = gradeForScore(row.score);
      const credits = Number(row.course_credits || 0);
      return {
        ...row,
        credits,
        grade: grade.grade,
        gradePoint: grade.point,
        qualityPoints: grade.point * credits,
      };
    }),
    [rows],
  );

  const groups = useMemo(() => {
    const map = new Map();
    for (const row of enriched) {
      const key = resultKey(row.session, row.semester);
      if (!map.has(key)) map.set(key, { session: row.session, semester: row.semester, rows: [] });
      map.get(key).rows.push(row);
    }
    return [...map.values()]
      .map((group) => ({ ...group, summary: computeGpa(group.rows) }))
      .sort((a, b) => {
        if (a.session !== b.session) return String(b.session).localeCompare(String(a.session));
        return sortSemesters(a.semester, b.semester);
      });
  }, [enriched]);

  const cumulative = useMemo(() => computeGpa(enriched), [enriched]);

  return (
    <div>
      <PageHeader
        title="Results"
        description="Published results with semester GPA and cumulative GPA on a 5.0 scale."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'CGPA', value: formatGpa(cumulative.gpa) },
          { label: 'Total credits', value: cumulative.credits },
          { label: 'Quality points', value: formatScore(cumulative.qualityPoints) },
          { label: 'Courses graded', value: enriched.length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      {loading ? <TableSkeleton cols={6} /> : groups.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No published results yet"
          description="Your results will appear here once your lecturers submit them and an administrator publishes them."
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={resultKey(group.session, group.semester)} className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-indigo-600" />
                  <div>
                    <h2 className="font-semibold text-gray-900">{group.session} · {group.semester} semester</h2>
                    <p className="text-xs text-gray-500">{group.rows.length} course{group.rows.length === 1 ? '' : 's'} · {group.summary.credits} credits</p>
                  </div>
                </div>
                <div className="rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700">
                  GPA {formatGpa(group.summary.gpa)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-5 py-3 font-medium">Course</th>
                      <th className="px-5 py-3 font-medium">Credits</th>
                      <th className="px-5 py-3 font-medium">Score</th>
                      <th className="px-5 py-3 font-medium">Grade</th>
                      <th className="px-5 py-3 font-medium">Grade point</th>
                      <th className="px-5 py-3 font-medium">Quality points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {group.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-gray-900">{row.course_code} — {row.course_name}</p>
                        </td>
                        <td className="px-5 py-3 text-gray-600">{row.credits}</td>
                        <td className="px-5 py-3 text-gray-600">{formatScore(row.score)}</td>
                        <td className="px-5 py-3 font-medium text-gray-900">{row.grade}</td>
                        <td className="px-5 py-3 text-gray-600">{row.gradePoint}</td>
                        <td className="px-5 py-3 text-gray-600">{row.qualityPoints}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 text-gray-700">
                    <tr>
                      <td className="px-5 py-3 font-medium" colSpan={2}>Semester total</td>
                      <td className="px-5 py-3" colSpan={3} />
                      <td className="px-5 py-3 font-medium">{group.summary.qualityPoints} / {group.summary.credits} credits</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          ))}

          <section className="rounded-xl border border-indigo-100 bg-indigo-50 p-5 text-sm text-indigo-900">
            <p className="font-semibold">How your GPA is calculated</p>
            <p className="mt-1">
              GPA = total quality points ÷ total credit units. Each course earns
              {' '}Grade Point × Credit Units quality points (A=5, B=4, C=3, D=2, E=1, F=0).
            </p>
            <p className="mt-2">
              CGPA across all semesters = {formatScore(cumulative.qualityPoints)} quality points ÷ {cumulative.credits} credits = <strong>{formatGpa(cumulative.gpa)}</strong>.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
