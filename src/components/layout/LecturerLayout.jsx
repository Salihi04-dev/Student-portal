import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';

const titles = {
  '/lecturer': 'Dashboard',
  '/lecturer/students': 'My Students',
  '/lecturer/results': 'Results',
  '/lecturer/announcements': 'Internal Memos',
};

export default function LecturerLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = titles[location.pathname] || 'Lecturer';

  return (
    <div className="min-h-screen bg-gray-50 lg:flex">
      <Sidebar role="lecturer" open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="min-w-0 flex-1">
        <TopBar title={title} onMenu={() => setSidebarOpen(true)} />
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
