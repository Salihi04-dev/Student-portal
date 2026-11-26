import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';

export default function RoleRoute({ allow }) {
  const { profile } = useAuth();
  if (!profile) return <Navigate to="/login" replace />;
  if (!allow.includes(profile.role)) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/student'} replace />;
  }
  return <Outlet />;
}
