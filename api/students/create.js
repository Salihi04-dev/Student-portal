import crypto from 'node:crypto';
import { requireAdmin } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString, isEmail, optionalString } from '../_lib/validation.js';

function generateTempPassword() {
  // 12 chars, URL-safe base64 slice; strong enough for temporary password shown once.
  return crypto.randomBytes(9).toString('base64url').slice(0, 12);
}

async function cleanupAuthUser(userId) {
  if (!userId) return;
  await supabaseAdmin.auth.admin.deleteUser(userId);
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

  const fullName = cleanString(body.full_name);
  const email = cleanString(body.email).toLowerCase();
  const studentNumber = optionalString(body.student_number);
  const phone = optionalString(body.phone);
  const address = optionalString(body.address);
  const departmentId = optionalString(body.department_id);

  if (!fullName) return json(res, 400, { error: 'Full name is required.' });
  if (!isEmail(email)) return json(res, 400, { error: 'A valid email is required.' });

  if (departmentId) {
    const { data: department, error: departmentError } = await supabaseAdmin
      .from('departments')
      .select('id')
      .eq('id', departmentId)
      .maybeSingle();
    if (departmentError) return json(res, 500, { error: 'Failed to verify the selected department.' });
    if (!department) return json(res, 400, { error: 'The selected department does not exist.' });
  }

  const tempPassword = generateTempPassword();
  let createdUserId = null;

  try {
    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (existingProfile) {
      return json(res, 409, { error: 'A profile with this email already exists.' });
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'student' },
    });

    if (createError) {
      return json(res, 400, { error: createError.message || 'Failed to create auth user.' });
    }

    createdUserId = created?.user?.id;
    if (!createdUserId) {
      return json(res, 500, { error: 'Auth user was not created.' });
    }

    const { error: profileError } = await supabaseAdmin.from('profiles').insert({
      id: createdUserId,
      role: 'student',
      full_name: fullName,
      email,
      must_change_password: true,
    });
    if (profileError) throw profileError;

    const { error: studentError } = await supabaseAdmin.from('students').insert({
      id: createdUserId,
      student_number: studentNumber,
      phone,
      address,
    });
    if (studentError) throw studentError;

    if (departmentId) {
      const { error: enrollError } = await supabaseAdmin.from('enrollments').insert({
        student_id: createdUserId,
        department_id: departmentId,
        enrolled_by: admin.user.id,
      });
      if (enrollError) throw enrollError;
    }

    return json(res, 201, {
      student: {
        id: createdUserId,
        full_name: fullName,
        email,
        student_number: studentNumber,
        phone,
        address,
        department_id: departmentId || null,
        must_change_password: true,
      },
      temporaryPassword: tempPassword,
    });
  } catch (error) {
    console.error('Student creation failed, rolling back', error);
    try {
      if (createdUserId) {
        await supabaseAdmin.from('students').delete().eq('id', createdUserId);
        await supabaseAdmin.from('profiles').delete().eq('id', createdUserId);
        await cleanupAuthUser(createdUserId);
      }
    } catch (cleanupError) {
      console.error('Rollback failed', cleanupError);
    }

    const message = error?.message || 'Failed to create student.';
    const conflict = /duplicate|unique/i.test(message);
    return json(res, conflict ? 409 : 500, { error: message });
  }
}
