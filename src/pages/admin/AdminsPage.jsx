import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import AvatarInitials from '../../components/common/AvatarInitials.jsx';
import TempPasswordModal from '../../components/common/TempPasswordModal.jsx';
import { TableSkeleton } from '../../components/common/LoadingSkeleton.jsx';

const emptyForm = { full_name: '', email: '' };

async function postAdminAction(path, body) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Missing session token.');

  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Request failed.');
  return payload;
}

export default function AdminAdminsPage() {
  const { user } = useAuth();
  const superAdminId = user?.id;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [tempPassword, setTempPassword] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, must_change_password')
      .eq('role', 'admin')
      .order('full_name');

    if (error) toast.error(error.message);
    else setRows(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const sortedRows = useMemo(() => [...rows].sort((a, b) => {
    const superA = a.id === superAdminId ? 0 : 1;
    const superB = b.id === superAdminId ? 0 : 1;
    if (superA !== superB) return superA - superB;
    return String(a.full_name || '').localeCompare(String(b.full_name || ''));
  }), [rows, superAdminId]);

  const openCreate = () => {
    setForm(emptyForm);
    setModalOpen(true);
  };

  const save = async (event) => {
    event.preventDefault();
    const fullName = form.full_name.trim();
    const email = form.email.trim().toLowerCase();
    if (!fullName) return toast.error('Full name is required.');
    if (!email) return toast.error('Email is required.');

    setSaving(true);
    try {
      const payload = await postAdminAction('/api/admins/create', {
        full_name: fullName,
        email,
      });
      setTempPassword({
        title: 'Admin created',
        name: payload.admin?.full_name,
        email: payload.admin?.email,
        password: payload.temporaryPassword,
      });
      toast.success('Admin created');
      setModalOpen(false);
      setForm(emptyForm);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to create admin.');
    } finally {
      setSaving(false);
    }
  };

  const confirmReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const payload = await postAdminAction('/api/admins/reset-password', { adminId: resetTarget.id });
      setTempPassword({
        title: 'Admin password reset',
        name: payload.admin?.full_name,
        email: payload.admin?.email,
        password: payload.temporaryPassword,
      });
      toast.success('Password reset');
      setResetTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await postAdminAction('/api/admins/delete', { adminId: deleteTarget.id });
      toast.success('Admin deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to delete admin.');
    } finally {
      setDeleting(false);
    }
  };

  const renderActions = (row) => {
    if (row.id === superAdminId) {
      return <span className="text-xs font-medium text-indigo-600">Protected</span>;
    }
    return (
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setResetTarget(row)}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-indigo-600"
          title="Reset password"
        >
          <KeyRound className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setDeleteTarget(row)}
          className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"
          title="Delete admin"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title="Admins"
        description="Create and manage administrator accounts."
        action={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add admin
          </button>
        }
      />

      <div className="mb-4 flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-900">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          You are signed in as the super admin. Other admins can use the rest of the dashboard,
          but they will not see this page or be able to create admins.
        </p>
      </div>

      {loading ? (
        <TableSkeleton cols={4} />
      ) : sortedRows.length === 0 ? (
        <EmptyState
          title="No admins yet"
          description="Add an administrator account to give someone access to the dashboard."
          actionLabel="Add admin"
          onAction={openCreate}
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Admin</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {sortedRows.map((row) => {
                    const superAdmin = row.id === superAdminId;
                    return (
                      <tr key={row.id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <AvatarInitials name={row.full_name} />
                            <div>
                              <p className="flex items-center gap-1.5 font-medium text-gray-900">
                                {row.full_name}
                                {superAdmin && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                    <ShieldCheck className="h-3 w-3" /> Super admin
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-gray-500">
                                {row.must_change_password ? 'Temporary password pending' : 'Active'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{row.email}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            row.must_change_password
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-green-100 text-green-700'
                          }`}>
                            {row.must_change_password ? 'Password change required' : 'Active'}
                          </span>
                        </td>
                        <td className="px-4 py-3">{renderActions(row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {sortedRows.map((row) => {
              const superAdmin = row.id === superAdminId;
              return (
                <div key={row.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarInitials name={row.full_name} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-900">{row.full_name}</p>
                        <p className="truncate text-xs text-gray-500">{row.email}</p>
                      </div>
                    </div>
                    {superAdmin && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                        <ShieldCheck className="h-3 w-3" /> Super
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                      row.must_change_password
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-green-100 text-green-700'
                    }`}>
                      {row.must_change_password ? 'Password change required' : 'Active'}
                    </span>
                    {renderActions(row)}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <Modal open={modalOpen} title="Add admin" onClose={() => !saving && setModalOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
            <input
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
            The new admin gets access to students, lecturers, colleges, departments, courses,
            results, and announcements. They will not see this Admins page. A temporary password
            will be generated and shown once.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create admin'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!resetTarget}
        title="Reset admin password"
        message={`Reset the password for ${resetTarget?.full_name}? Their current password will stop working immediately.`}
        confirmLabel="Reset password"
        danger
        loading={resetting}
        onClose={() => !resetting && setResetTarget(null)}
        onConfirm={confirmReset}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete admin"
        message={`Delete ${deleteTarget?.full_name}? This removes their admin account permanently.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <TempPasswordModal
        open={!!tempPassword}
        title={tempPassword?.title || 'Temporary password'}
        data={tempPassword}
        onClose={() => setTempPassword(null)}
        note="The admin must change this password on next login."
      />
    </div>
  );
}
