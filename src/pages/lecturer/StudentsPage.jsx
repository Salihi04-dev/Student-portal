import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Search, Users } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';
import { formatDate } from '../../lib/formatters.js';

export default function LecturerStudentsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data, error } = await supabase
        .from('lecturer_students_overview')
        .select('student_id, course_id, course_code, course_name, full_name, email, student_number, session, semester, registered_at')
        .order('course_code')
        .order('session', { ascending: false })
        .order('semester')
        .order('full_name');
      if (error) toast.error(error.message);
      else setRows(data || []);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.full_name, r.email, r.student_number, r.course_code, r.course_name, r.session, r.semester]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const row of filtered) {
      const key = `${row.course_id}::${row.session}::${row.semester}`;
      if (!map.has(key)) {
        map.set(key, {
          courseCode: row.course_code,
          courseName: row.course_name,
          session: row.session,
          semester: row.semester,
          students: [],
        });
      }
      map.get(key).students.push(row);
    }
    return [...map.values()];
  }, [filtered]);

  return (
    <div>
      <PageHeader title="My Students" description="Students registered in the courses assigned to you." />

      <div className="mb-4 max-w-sm">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search students or courses"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {loading ? <TableSkeleton cols={4} /> : grouped.length === 0 ? (
        <EmptyState icon={Users} title="No students found" description={rows.length === 0 ? 'You have no students in your assigned courses yet.' : 'No students match your search.'} />
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={`${group.courseCode}::${group.session}::${group.semester}`} className="rounded-xl border border-gray-100 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-gray-900">{group.courseCode} — {group.courseName}</h2>
                  <p className="text-xs text-gray-500">{group.session} · {group.semester} semester · {group.students.length} student{group.students.length === 1 ? '' : 's'}</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Email</th>
                      <th className="px-5 py-3 font-medium">Student number</th>
                      <th className="px-5 py-3 font-medium">Registered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {group.students.map((student) => (
                      <tr key={student.student_id}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <AvatarInitials name={student.full_name} />
                            <span className="font-medium text-gray-900">{student.full_name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-gray-600">{student.email}</td>
                        <td className="px-5 py-3 text-gray-600">{student.student_number || '—'}</td>
                        <td className="px-5 py-3 text-gray-500">{formatDate(student.registered_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
