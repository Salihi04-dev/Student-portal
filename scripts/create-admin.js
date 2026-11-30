/**
 * Create (or promote) a portal admin account.
 *
 * Usage:
 *   npm run create-admin -- --email admin2@example.com --name "Jane Doe"
 *   npm run create-admin -- --email admin2@example.com --name "Jane Doe" --password "MyPassw0rd!"
 *
 * Options:
 *   --email     Required. Login email for the admin.
 *   --name      Optional. Display name (defaults to "Administrator").
 *   --password  Optional. If omitted, a temporary password is generated and printed once.
 *   --keep-temp-password  Optional. Force the admin to change the password on first login.
 *
 * Requires in .env.local (or environment):
 *   SUPABASE_URL=https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
 *
 * If the auth user already exists, its password is reset and the profile is promoted to admin.
 *
 * Only the account with the Auth email admin@studentportal.com is the app's super admin
 * (it can open the Admins page). Accounts created here get the normal admin dashboard.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    if (key === 'keep-temp-password') {
      args.keepTempPassword = true;
      continue;
    }
    const value = argv[i + 1];
    if (value && !value.startsWith('--')) {
      args[key] = value;
      i += 1;
    }
  }
  return args;
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 12);
}

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL and/or SUPABASE_SERVICE_ROLE_KEY. Add them to .env.local.');
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const email = String(args.email || '').trim().toLowerCase();
const fullName = String(args.name || '').trim() || 'Administrator';
const providedPassword = String(args.password || '').trim();

if (!email || !isEmail(email)) {
  console.error('Usage: npm run create-admin -- --email admin2@example.com --name "Jane Doe" [--password "..."]');
  console.error('A valid --email is required.');
  process.exit(1);
}

const password = providedPassword || generateTempPassword();
const generated = !providedPassword;
const mustChangePassword = args.keepTempPassword === true;

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findAuthUserByEmail(targetEmail) {
  let page = 1;
  const perPage = 200;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === targetEmail);
    if (match) return match;
    if (data.users.length < perPage) return null;
    page += 1;
  }
}

async function main() {
  const existing = await findAuthUserByEmail(email);
  let userId;
  let action;

  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: { ...(existing.user_metadata || {}), full_name: fullName, role: 'admin' },
    });
    if (error) throw error;
    userId = data.user.id;
    action = 'updated';
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'admin' },
    });
    if (error) throw error;
    userId = data.user.id;
    action = 'created';
  }

  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId,
    role: 'admin',
    full_name: fullName,
    email,
    must_change_password: mustChangePassword,
  });
  if (profileError) throw profileError;

  console.log(`Admin account ${action}.`);
  console.log(`  Name:  ${fullName}`);
  console.log(`  Email: ${email}`);
  if (generated) {
    console.log(`  Temporary password: ${password}`);
    console.log('  (Shown once. Share it securely, then ask the admin to change it after login.)');
  } else {
    console.log('  Password: the one you supplied.');
  }
  console.log(`  User ID: ${userId}`);
  if (mustChangePassword) {
    console.log('  The admin must change the password on first login.');
  }
}

main().catch((error) => {
  console.error('Failed to create admin:', error.message || error);
  process.exit(1);
});
