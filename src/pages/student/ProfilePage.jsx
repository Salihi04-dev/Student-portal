import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

export default function StudentProfilePage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [student, setStudent] = useState(null);
  const [department, setDepartment] = useState(null);
  const [form, setForm] = useState({ phone: '', address: '' });

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [studentRes, enrollRes] = await Promise.all([
        supabase
          .from('students')
          .select('id, student_number, phone, address')
          .eq('id', profile.id)
          .maybeSingle(),
        supabase
          .from('enrollments')
          .select('department_id, departments(code, name, faculties(name))')
          .eq('student_id', profile.id)
          .maybeSingle(),
      ]);
      if (studentRes.error) toast.error(studentRes.error.message);
      if (enrollRes.error) toast.error(enrollRes.error.message);
      setStudent(studentRes.data);
      setDepartment(enrollRes.data?.departments || null);
      setForm({ phone: studentRes.data?.phone || '', address: studentRes.data?.address || '' });
      setLoading(false);
    }
    if (profile?.id) load();
  }, [profile?.id]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('update_my_contact', {
        p_phone: form.phone,
        p_address: form.address,
      });
      if (error) throw error;
      setStudent(data);
      toast.success('Contact details updated');
    } catch (error) {
      toast.error(error.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton rows={4} cols={2} />;

  return (
    <div>
      <PageHeader title="My Profile" description="View your details and update your contact information." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Profile details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-gray-500">Full name</dt><dd className="font-medium text-gray-900">{profile?.full_name}</dd></div>
            <div><dt className="text-gray-500">Email</dt><dd className="font-medium text-gray-900">{profile?.email}</dd></div>
            <div><dt className="text-gray-500">Student number</dt><dd className="font-medium text-gray-900">{student?.student_number || '—'}</dd></div>
            <div><dt className="text-gray-500">College</dt><dd className="font-medium text-gray-900">{department?.faculties?.name || '—'}</dd></div>
            <div><dt className="text-gray-500">Department</dt><dd className="font-medium text-gray-900">{department ? `${department.code} — ${department.name}` : '—'}</dd></div>
            <div><dt className="text-gray-500">Role</dt><dd className="font-medium capitalize text-gray-900">{profile?.role}</dd></div>
          </dl>
        </section>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">Contact details</h2>
          <p className="mt-1 text-sm text-gray-500">You can update only your phone and address.</p>
          <form onSubmit={save} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Address</label>
              <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={3} />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save contact details'}</button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
