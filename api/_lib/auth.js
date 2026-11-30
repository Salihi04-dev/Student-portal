import { getAnonClient, supabaseAdmin } from './supabaseAdmin.js';
import { getBearerToken, json } from './http.js';

// Only this Supabase Auth account can manage other admin accounts.
// The check uses the verified Auth email, not the editable profile email.
export const SUPER_ADMIN_EMAIL = 'admin@studentportal.com';

export function isSuperAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export async function requireAdmin(req, res) {
  const token = getBearerToken(req);
  if (!token) {
    json(res, 401, { error: 'Missing authorization token.' });
    return null;
  }

  const anon = getAnonClient();
  const { data: userData, error: userError } = await anon.auth.getUser(token);
  if (userError || !userData?.user) {
    json(res, 401, { error: 'Invalid or expired session.' });
    return null;
  }

  const user = userData.user;
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, full_name, email')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('Profile lookup failed', profileError);
    json(res, 500, { error: 'Failed to verify user role.' });
    return null;
  }

  if (!profile || profile.role !== 'admin') {
    json(res, 403, { error: 'Admin access required.' });
    return null;
  }

  return { user, profile };
}

export async function requireSuperAdmin(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return null;

  if (!isSuperAdminEmail(admin.user.email)) {
    json(res, 403, { error: 'Super admin access required.' });
    return null;
  }

  return admin;
}
