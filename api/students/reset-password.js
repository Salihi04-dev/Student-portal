import crypto from 'node:crypto';
import { requireAdmin } from '../_lib/auth.js';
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

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  let body;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Invalid request body.' });
  }

  const studentId = cleanString(body.studentId || body.id);
  if (!studentId) return json(res, 400, { error: 'studentId is required.' });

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

    const tempPassword = generateTempPassword();

    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(studentId, {
      password: tempPassword,
    });
    if (authError) throw authError;

    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ must_change_password: true })
      .eq('id', studentId);
    if (updateError) throw updateError;

    return json(res, 200, {
      student: {
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
      },
      temporaryPassword: tempPassword,
    });
  } catch (error) {
    console.error('Student password reset failed', error);
    return json(res, 500, { error: error.message || 'Failed to reset student password.' });
  }
}
