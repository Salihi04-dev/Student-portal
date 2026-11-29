import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';

const titles = {
  '/student': 'Dashboard',
  '/student/profile': 'Profile',
  '/student/courses': 'My Courses',
  '/student/units': 'My Courses',
  '/student/results': 'Results',
  '/student/fees': 'Fees',
  '/student/announcements': 'Announcements',
};

export default function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = titles[location.pathname] || 'Student';

  return (
    <div className="min-h-screen bg-gray-50 lg:flex">
      <Sidebar role="student" open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <TopBar title={title} onMenu={() => setSidebarOpen(true)} />
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
