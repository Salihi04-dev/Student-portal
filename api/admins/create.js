import crypto from 'node:crypto';
import { requireSuperAdmin, SUPER_ADMIN_EMAIL } from '../_lib/auth.js';
import { json, readJsonBody } from '../_lib/http.js';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { cleanString, isEmail } from '../_lib/validation.js';

function generateTempPassword() {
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

  const superAdmin = await requireSuperAdmin(req, res);
  if (!superAdmin) return;

  let body;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Invalid request body.' });
  }

  const fullName = cleanString(body.full_name);
  const email = cleanString(body.email).toLowerCase();

  if (!fullName) return json(res, 400, { error: 'Full name is required.' });
  if (!isEmail(email)) return json(res, 400, { error: 'A valid email is required.' });
  if (email === SUPER_ADMIN_EMAIL) {
    return json(res, 409, { error: 'That email is reserved for the super admin.' });
  }

  const tempPassword = generateTempPassword();
  let createdUserId = null;

  try {
    const { data: existingProfile, error: existingError } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existingProfile) {
      return json(res, 409, { error: 'A profile with this email already exists.' });
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'admin' },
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
      role: 'admin',
      full_name: fullName,
      email,
      must_change_password: true,
    });
    if (profileError) throw profileError;

    return json(res, 201, {
      admin: {
        id: createdUserId,
        full_name: fullName,
        email,
        must_change_password: true,
      },
      temporaryPassword: tempPassword,
    });
  } catch (error) {
    console.error('Admin creation failed, rolling back', error);
    try {
      if (createdUserId) {
        await supabaseAdmin.from('profiles').delete().eq('id', createdUserId);
        await cleanupAuthUser(createdUserId);
      }
    } catch (cleanupError) {
      console.error('Rollback failed', cleanupError);
    }

    const message = error?.message || 'Failed to create admin.';
    const conflict = /duplicate|unique|already/i.test(message);
    return json(res, conflict ? 409 : 500, { error: message });
  }
}
