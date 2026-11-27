export const ROLES = {
  ADMIN: 'admin',
  STUDENT: 'student',
  LECTURER: 'lecturer',
};

export const PAGE_SIZE = 10;

export const ANNOUNCEMENT_BANNER_LIMIT = 3;

export function homePathForRole(role) {
  if (role === ROLES.ADMIN) return '/admin';
  if (role === ROLES.LECTURER) return '/lecturer';
  return '/student';
}
