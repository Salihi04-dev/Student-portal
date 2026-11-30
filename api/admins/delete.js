import { requireSuperAdmin, isSuperAdminEmail } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString } from '../_lib/validation.js';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return json(res, 405, { error: 'Method not allowed.' });
  }

  const superAdmin = await requireSuperAdmin(req, res);
  if (!superAdmin) return;

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Invalid request body.' });
  }

  const adminId = cleanString(body.adminId || body.id || req.query?.id);
  if (!adminId) return json(res, 400, { error: 'adminId is required.' });
  if (adminId === superAdmin.profile.id) {
    return json(res, 400, { error: 'You cannot delete your own account.' });
  }

  try {
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, role, full_name, email')
      .eq('id', adminId)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.role !== 'admin') {
      return json(res, 404, { error: 'Admin not found.' });
    }

    const { data: authData, error: authLookupError } = await supabaseAdmin.auth.admin.getUserById(adminId);
    if (authLookupError) throw authLookupError;
    if (!authData?.user) {
      return json(res, 404, { error: 'Admin auth account not found.' });
    }
    if (isSuperAdminEmail(authData.user.email)) {
      return json(res, 400, { error: 'The super admin account cannot be deleted.' });
    }

    const { error: profileDeleteError } = await supabaseAdmin.from('profiles').delete().eq('id', adminId);
    if (profileDeleteError) throw profileDeleteError;

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(adminId);
    if (authError) {
      console.error('Auth user deletion failed after profile cleanup', authError);
      return json(res, 500, {
        error: `Admin profile removed, but auth account deletion failed: ${authError.message}. Remove the auth user manually in Supabase Auth if needed.`,
      });
    }

    return json(res, 200, { success: true, id: adminId });
  } catch (error) {
    console.error('Admin deletion failed', error);
    return json(res, 500, { error: error.message || 'Failed to delete admin.' });
  }
}
