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

  const lecturerId = cleanString(body.lecturerId || body.id || req.query?.id);
  if (!lecturerId) return json(res, 400, { error: 'lecturerId is required.' });
  if (lecturerId === admin.profile.id) {
    return json(res, 400, { error: 'You cannot delete your own account.' });
  }

  try {
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, role, full_name, email')
      .eq('id', lecturerId)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.role !== 'lecturer') {
      return json(res, 404, { error: 'Lecturer not found.' });
    }

    const { error: assignmentError } = await supabaseAdmin
      .from('lecturer_courses')
      .delete()
      .eq('lecturer_id', lecturerId);
    if (assignmentError) throw assignmentError;

    const { error: profileDeleteError } = await supabaseAdmin.from('profiles').delete().eq('id', lecturerId);
    if (profileDeleteError) throw profileDeleteError;

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(lecturerId);
    if (authError) {
      console.error('Auth user deletion failed after DB cleanup', authError);
      return json(res, 500, {
        error: `Lecturer data removed, but auth account deletion failed: ${authError.message}. Remove the auth user manually in Supabase Auth if needed.`,
      });
    }

    return json(res, 200, { success: true, id: lecturerId });
  } catch (error) {
    console.error('Lecturer deletion failed', error);
    return json(res, 500, { error: error.message || 'Failed to delete lecturer.' });
  }
}
