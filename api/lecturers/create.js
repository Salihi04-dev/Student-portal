import crypto from 'node:crypto';
import { requireAdmin } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString, isEmail } from '../_lib/validation.js';

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 12);
}

function normalizeCourseIds(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((id) => String(id || '').trim()).filter(Boolean))];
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
  const courseIds = normalizeCourseIds(body.course_ids);

  if (!fullName) return json(res, 400, { error: 'Full name is required.' });
  if (!isEmail(email)) return json(res, 400, { error: 'A valid email is required.' });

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

    if (courseIds.length > 0) {
      const { data: courses, error: courseError } = await supabaseAdmin
        .from('courses')
        .select('id')
        .in('id', courseIds);
      if (courseError) throw courseError;
      if ((courses || []).length !== courseIds.length) {
        return json(res, 400, { error: 'One or more selected courses do not exist.' });
      }
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'lecturer' },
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
      role: 'lecturer',
      full_name: fullName,
      email,
      must_change_password: true,
    });
    if (profileError) throw profileError;

    if (courseIds.length > 0) {
      const { error: assignError } = await supabaseAdmin.from('lecturer_courses').insert(
        courseIds.map((courseId) => ({ lecturer_id: createdUserId, course_id: courseId })),
      );
      if (assignError) throw assignError;
    }

    return json(res, 201, {
      lecturer: {
        id: createdUserId,
        full_name: fullName,
        email,
        course_ids: courseIds,
        must_change_password: true,
      },
      temporaryPassword: tempPassword,
    });
  } catch (error) {
    console.error('Lecturer creation failed, rolling back', error);
    try {
      if (createdUserId) {
        await supabaseAdmin.from('lecturer_courses').delete().eq('lecturer_id', createdUserId);
        await supabaseAdmin.from('profiles').delete().eq('id', createdUserId);
        await cleanupAuthUser(createdUserId);
      }
    } catch (cleanupError) {
      console.error('Rollback failed', cleanupError);
    }

    const message = error?.message || 'Failed to create lecturer.';
    const conflict = /duplicate|unique/i.test(message);
    return json(res, conflict ? 409 : 500, { error: message });
  }
}
