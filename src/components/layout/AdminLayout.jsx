import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';

const titles = {
  '/admin': 'Dashboard',
  '/admin/students': 'Students',
  '/admin/lecturers': 'Lecturers',
  '/admin/admins': 'Admins',
  '/admin/colleges': 'Colleges',
  '/admin/faculties': 'Colleges',
  '/admin/departments': 'Departments',
  '/admin/courses': 'Courses',
  '/admin/units': 'Courses',
  '/admin/results': 'Results',
  '/admin/announcements': 'Announcements',
};

export default function AdminLayout() {
  const { isSuperAdmin } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const base = location.pathname.match(/^\/admin\/students\/[^/]+/) ? 'Student Details' : null;
  const title = base || titles[location.pathname] || 'Admin';

  return (
    <div className="min-h-screen bg-gray-50 lg:flex">
      <Sidebar role="admin" isSuperAdmin={isSuperAdmin} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <TopBar title={title} onMenu={() => setSidebarOpen(true)} />
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
