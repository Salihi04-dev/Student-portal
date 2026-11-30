export const ROLES = {
  ADMIN: 'admin',
  STUDENT: 'student',
  LECTURER: 'lecturer',
};

export const PAGE_SIZE = 10;

export const ANNOUNCEMENT_BANNER_LIMIT = 3;

// The one account allowed to create and manage other admin accounts.
// Access is checked against the authenticated Supabase Auth email, not the
// editable profile row, so another admin cannot claim this by editing profiles.
export const SUPER_ADMIN_EMAIL = 'admin@studentportal.com';

export function isSuperAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function homePathForRole(role) {
  if (role === ROLES.ADMIN) return '/admin';
  if (role === ROLES.LECTURER) return '/lecturer';
  return '/student';
}
