import { getAnonClient, supabaseAdmin } from './supabaseAdmin.js';
import { getBearerToken, json } from './http.js';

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
