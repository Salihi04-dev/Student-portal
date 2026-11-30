import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Network,
  ShieldCheck,
  StickyNote,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';

const adminItems = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/lecturers', label: 'Lecturers', icon: UserCog },
  { to: '/admin/colleges', label: 'Colleges', icon: Building2 },
  { to: '/admin/departments', label: 'Departments', icon: Network },
  { to: '/admin/courses', label: 'Courses', icon: GraduationCap },
  { to: '/admin/results', label: 'Results', icon: ClipboardList },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
];

const superAdminItem = { to: '/admin/admins', label: 'Admins', icon: ShieldCheck };

const studentItems = [
  { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/student/profile', label: 'Profile', icon: Users },
  { to: '/student/courses', label: 'My Courses', icon: BookOpen },
  { to: '/student/results', label: 'Results', icon: ClipboardList },
  { to: '/student/fees', label: 'Fees', icon: Wallet },
  { to: '/student/announcements', label: 'Announcements', icon: Megaphone },
];

const lecturerItems = [
  { to: '/lecturer', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/lecturer/students', label: 'My Students', icon: Users },
  { to: '/lecturer/results', label: 'Results', icon: ClipboardList },
  { to: '/lecturer/announcements', label: 'Internal Memos', icon: StickyNote },
];

export default function Sidebar({ role, isSuperAdmin = false, open, onClose }) {
  let items = role === 'lecturer' ? lecturerItems : studentItems;
  if (role === 'admin') {
    items = isSuperAdmin
      ? [...adminItems.slice(0, 3), superAdminItem, ...adminItems.slice(3)]
      : adminItems;
  }
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-gray-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-gray-100 px-5">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-600 p-1.5 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold leading-tight text-gray-900">Student Management System</span>
          </div>
          <button type="button" className="rounded p-1 text-gray-400 hover:bg-gray-100 lg:hidden" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="space-y-1 p-3">
          {items.map(({ to, label, icon, end }) => {
            const Icon = icon;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                {label}
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
