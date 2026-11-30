import crypto from 'node:crypto';
import { requireSuperAdmin, isSuperAdminEmail } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString } from '../_lib/validation.js';

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 12);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { error: 'Method not allowed.' });
  }

  const superAdmin = await requireSuperAdmin(req, res);
  if (!superAdmin) return;

  let body;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Invalid request body.' });
  }

  const adminId = cleanString(body.adminId || body.id);
  if (!adminId) return json(res, 400, { error: 'adminId is required.' });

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
      return json(res, 400, { error: 'The super admin password cannot be reset from this page.' });
    }

    const tempPassword = generateTempPassword();

    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(adminId, {
      password: tempPassword,
    });
    if (authError) throw authError;

    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ must_change_password: true })
      .eq('id', adminId);
    if (updateError) throw updateError;

    return json(res, 200, {
      admin: {
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
      },
      temporaryPassword: tempPassword,
    });
  } catch (error) {
    console.error('Admin password reset failed', error);
    return json(res, 500, { error: error.message || 'Failed to reset admin password.' });
  }
}
