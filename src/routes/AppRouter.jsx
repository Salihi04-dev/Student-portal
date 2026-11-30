import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { ROLES, homePathForRole } from '../lib/constants.js';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import RoleRoute from '../components/layout/RoleRoute.jsx';
import SuperAdminRoute from '../components/layout/SuperAdminRoute.jsx';
import AdminLayout from '../components/layout/AdminLayout.jsx';
import StudentLayout from '../components/layout/StudentLayout.jsx';
import LecturerLayout from '../components/layout/LecturerLayout.jsx';
import LoginPage from '../pages/auth/LoginPage.jsx';
import ChangePasswordPage from '../pages/auth/ChangePasswordPage.jsx';
import AdminDashboardPage from '../pages/admin/DashboardPage.jsx';
import AdminStudentsPage from '../pages/admin/StudentsPage.jsx';
import AdminStudentDetailPage from '../pages/admin/StudentDetailPage.jsx';
import AdminLecturersPage from '../pages/admin/LecturersPage.jsx';
import AdminAdminsPage from '../pages/admin/AdminsPage.jsx';
import AdminCollegesPage from '../pages/admin/CollegesPage.jsx';
import AdminDepartmentsPage from '../pages/admin/DepartmentsPage.jsx';
import AdminCoursesPage from '../pages/admin/CoursesPage.jsx';
import AdminResultsPage from '../pages/admin/ResultsPage.jsx';
import AdminAnnouncementsPage from '../pages/admin/AnnouncementsPage.jsx';
import StudentDashboardPage from '../pages/student/DashboardPage.jsx';
import StudentProfilePage from '../pages/student/ProfilePage.jsx';
import StudentCoursesPage from '../pages/student/CoursesPage.jsx';
import StudentResultsPage from '../pages/student/ResultsPage.jsx';
import StudentFeesPage from '../pages/student/FeesPage.jsx';
import StudentAnnouncementsPage from '../pages/student/AnnouncementsPage.jsx';
import LecturerDashboardPage from '../pages/lecturer/DashboardPage.jsx';
import LecturerStudentsPage from '../pages/lecturer/StudentsPage.jsx';
import LecturerResultsPage from '../pages/lecturer/ResultsPage.jsx';
import LecturerAnnouncementsPage from '../pages/lecturer/AnnouncementsPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

function HomeRedirect() {
  const { session, profile, loading } = useAuth();
  if (loading) return null;
  if (!session || !profile) return <Navigate to="/login" replace />;
  if (profile.must_change_password) return <Navigate to="/change-password" replace />;
  return <Navigate to={homePathForRole(profile.role)} replace />;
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
            <Route path="lecturers" element={<AdminLecturersPage />} />
            <Route path="admins" element={<SuperAdminRoute />}>
              <Route index element={<AdminAdminsPage />} />
            </Route>
            <Route path="colleges" element={<AdminCollegesPage />} />
            <Route path="faculties" element={<Navigate to="/admin/colleges" replace />} />
            <Route path="departments" element={<AdminDepartmentsPage />} />
            <Route path="courses" element={<AdminCoursesPage />} />
            <Route path="units" element={<Navigate to="/admin/courses" replace />} />
            <Route path="results" element={<AdminResultsPage />} />
            <Route path="announcements" element={<AdminAnnouncementsPage />} />
          </Route>
        </Route>

        <Route element={<RoleRoute allow={[ROLES.STUDENT]} />}>
          <Route path="/student" element={<StudentLayout />}>
            <Route index element={<StudentDashboardPage />} />
            <Route path="profile" element={<StudentProfilePage />} />
            <Route path="courses" element={<StudentCoursesPage />} />
            <Route path="units" element={<Navigate to="/student/courses" replace />} />
            <Route path="results" element={<StudentResultsPage />} />
            <Route path="fees" element={<StudentFeesPage />} />
            <Route path="announcements" element={<StudentAnnouncementsPage />} />
          </Route>
        </Route>

        <Route element={<RoleRoute allow={[ROLES.LECTURER]} />}>
          <Route path="/lecturer" element={<LecturerLayout />}>
            <Route index element={<LecturerDashboardPage />} />
            <Route path="students" element={<LecturerStudentsPage />} />
            <Route path="results" element={<LecturerResultsPage />} />
            <Route path="announcements" element={<LecturerAnnouncementsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
