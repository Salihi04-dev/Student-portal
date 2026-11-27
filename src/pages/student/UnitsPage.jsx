import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { BookOpen } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

export default function StudentUnitsPage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState(null);
  const [units, setUnits] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: enroll, error: enrollError } = await supabase
      .from('enrollments')
      .select('id, course_id, courses(id, code, name, credits)')
      .eq('student_id', profile.id)
      .maybeSingle();
    if (enrollError) toast.error(enrollError.message);
    setEnrollment(enroll || null);

    if (enroll?.course_id) {
      const [unitsRes, regRes] = await Promise.all([
        supabase.from('units').select('id, code, name, description').eq('course_id', enroll.course_id).order('name'),
        supabase.from('registrations').select('id, unit_id, created_at').eq('student_id', profile.id),
      ]);
      if (unitsRes.error) toast.error(unitsRes.error.message); else setUnits(unitsRes.data || []);
      if (regRes.error) toast.error(regRes.error.message); else setRegistrations(regRes.data || []);
    } else {
      setUnits([]);
      setRegistrations([]);
    }
    setLoading(false);
  }, [profile.id]);

  useEffect(() => { load(); }, [load]);

  const regByUnit = useMemo(() => new Map(registrations.map((r) => [r.unit_id, r])), [registrations]);

  const register = async (unitId) => {
    setBusyId(unitId);
    try {
      const { error } = await supabase.from('registrations').insert({ student_id: profile.id, unit_id: unitId });
      if (error) throw error;
      toast.success('Unit registered');
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to register.');
    } finally {
      setBusyId(null);
    }
  };

  const drop = async () => {
    if (!dropTarget) return;
    setBusyId(dropTarget.unit_id);
    try {
      const { error } = await supabase.from('registrations').delete().eq('id', dropTarget.id).eq('student_id', profile.id);
      if (error) throw error;
      toast.success('Unit dropped');
      setDropTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to drop unit.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader title="My Units" description={enrollment?.courses ? `Units for ${enrollment.courses.code} — ${enrollment.courses.name} (${enrollment.courses.credits ?? 0} credits)` : 'Browse and manage units in your enrolled course.'} />
      {loading ? <TableSkeleton cols={4} /> : !enrollment ? (
        <EmptyState icon={BookOpen} title="Not enrolled yet" description="You are not enrolled in a course. Ask an admin to enroll you before registering for units." />
      ) : units.length === 0 ? (
        <EmptyState icon={BookOpen} title="No units available" description="Your course does not have units yet." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {units.map((unit) => {
                  const reg = regByUnit.get(unit.id);
                  const busy = busyId === unit.id;
                  return (
                    <tr key={unit.id}>
                      <td className="px-4 py-3 font-medium text-gray-900">{unit.code}</td>
                      <td className="px-4 py-3 text-gray-700">{unit.name}</td>
                      <td className="px-4 py-3 text-gray-500">{unit.description || '—'}</td>
                      <td className="px-4 py-3">
                        {reg ? (
                          <button type="button" disabled={busy} onClick={() => setDropTarget(reg)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">{busy ? 'Working...' : 'Drop'}</button>
                        ) : (
                          <button type="button" disabled={busy} onClick={() => register(unit.id)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? 'Working...' : 'Register'}</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!dropTarget}
        title="Drop unit"
        message="Drop this unit from your registrations?"
        confirmLabel="Drop unit"
        danger
        loading={!!busyId}
        onClose={() => !busyId && setDropTarget(null)}
        onConfirm={drop}
      />
    </div>
  );
}
