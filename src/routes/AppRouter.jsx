import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { ROLES } from '../lib/constants.js';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import RoleRoute from '../components/layout/RoleRoute.jsx';
import AdminLayout from '../components/layout/AdminLayout.jsx';
import StudentLayout from '../components/layout/StudentLayout.jsx';
import LoginPage from '../pages/auth/LoginPage.jsx';
import ChangePasswordPage from '../pages/auth/ChangePasswordPage.jsx';
import AdminDashboardPage from '../pages/admin/DashboardPage.jsx';
import AdminStudentsPage from '../pages/admin/StudentsPage.jsx';
import AdminStudentDetailPage from '../pages/admin/StudentDetailPage.jsx';
import AdminCoursesPage from '../pages/admin/CoursesPage.jsx';
import AdminUnitsPage from '../pages/admin/UnitsPage.jsx';
import AdminAnnouncementsPage from '../pages/admin/AnnouncementsPage.jsx';
import StudentDashboardPage from '../pages/student/DashboardPage.jsx';
import StudentProfilePage from '../pages/student/ProfilePage.jsx';
import StudentUnitsPage from '../pages/student/UnitsPage.jsx';
import StudentAnnouncementsPage from '../pages/student/AnnouncementsPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

function HomeRedirect() {
  const { session, profile, loading } = useAuth();
  if (loading) return null;
  if (!session || !profile) return <Navigate to="/login" replace />;
  if (profile.must_change_password) return <Navigate to="/change-password" replace />;
  return <Navigate to={profile.role === ROLES.ADMIN ? '/admin' : '/student'} replace />;
}

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />

        <Route element={<RoleRoute allow={[ROLES.ADMIN]} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="students" element={<AdminStudentsPage />} />
            <Route path="students/:id" element={<AdminStudentDetailPage />} />
            <Route path="courses" element={<AdminCoursesPage />} />
            <Route path="units" element={<AdminUnitsPage />} />
            <Route path="announcements" element={<AdminAnnouncementsPage />} />
          </Route>
        </Route>

        <Route element={<RoleRoute allow={[ROLES.STUDENT]} />}>
          <Route path="/student" element={<StudentLayout />}>
            <Route index element={<StudentDashboardPage />} />
            <Route path="profile" element={<StudentProfilePage />} />
            <Route path="units" element={<StudentUnitsPage />} />
            <Route path="announcements" element={<StudentAnnouncementsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
