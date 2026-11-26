import { requireAdmin } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString } from '../_lib/validation.js';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return json(res, 405, { error: 'Method not allowed.' });
  }

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Invalid request body.' });
  }

  const studentId = cleanString(body.studentId || body.id || req.query?.id);
  if (!studentId) return json(res, 400, { error: 'studentId is required.' });
  if (studentId === admin.profile.id) {
    return json(res, 400, { error: 'You cannot delete your own account.' });
  }

  try {
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, role, full_name, email')
      .eq('id', studentId)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.role !== 'student') {
      return json(res, 404, { error: 'Student not found.' });
    }

    // Delete Auth user first? Safer to remove DB rows so app data is gone even if auth delete has issues,
    // but we must be careful. Preferred: delete auth user via admin API; DB has ON DELETE CASCADE from profiles->auth.
    // Supabase admin deleteUser removes auth user; profile cascade may not apply from auth->profiles in hosted env depending config.
    // We explicitly clean app rows and then delete auth user; rollback is limited for auth deletion.
    const { error: studentDeleteError } = await supabaseAdmin.from('students').delete().eq('id', studentId);
    if (studentDeleteError) throw studentDeleteError;
    const { error: profileDeleteError } = await supabaseAdmin.from('profiles').delete().eq('id', studentId);
    if (profileDeleteError) throw profileDeleteError;

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(studentId);
    if (authError) {
      // App rows already removed; report clearly.
      console.error('Auth user deletion failed after DB cleanup', authError);
      return json(res, 500, {
        error: `Student data removed, but auth account deletion failed: ${authError.message}. Remove the auth user manually in Supabase Auth if needed.`,
      });
    }

    return json(res, 200, { success: true, id: studentId });
  } catch (error) {
    console.error('Student deletion failed', error);
    return json(res, 500, { error: error.message || 'Failed to delete student.' });
  }
}
