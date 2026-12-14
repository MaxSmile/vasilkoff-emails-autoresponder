import {
  BookOpenText,
  Bot,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessagesSquare,
  Settings2,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const links = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/activity', label: 'Activity', icon: MessagesSquare },
  { to: '/profiles', label: 'Response profiles', icon: Users },
  { to: '/knowledge', label: 'Knowledge base', icon: BookOpenText },
  { to: '/ai-settings', label: 'AI settings', icon: Bot },
  { to: '/accounts', label: 'Email accounts', icon: Mail },
  { to: '/follow-up', label: 'Follow-up', icon: Settings2 },
  { to: '/settings', label: 'Automation settings', icon: Settings2 },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const nav = (
    <nav className="space-y-1 p-3" aria-label="Main navigation">
      {links.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
            }`
          }
        >
          <Icon className="h-4.5 w-4.5" />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-white lg:block">
        <Link to="/" className="flex h-16 items-center gap-3 border-b px-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-white">
            <Mail className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-bold">Autoresponder</span>
            <span className="block text-xs text-slate-500">Admin workspace</span>
          </span>
        </Link>
        {nav}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            className="absolute inset-0 bg-slate-950/40"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b px-5 font-bold">
              Autoresponder
              <button aria-label="Close menu" onClick={() => setMobileOpen(false)}>
                <X />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white/90 px-4 backdrop-blur sm:px-7">
          <button
            aria-label="Open menu"
            className="rounded-lg p-2 text-slate-600 lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="hidden text-sm font-medium text-slate-500 sm:block">
            Email automation control center
          </span>
          <div className="relative ml-auto">
            <button
              className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100"
              onClick={() => setUserOpen(!userOpen)}
            >
              {user?.photoURL ? (
                <img
                  className="h-8 w-8 rounded-full"
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  {user?.displayName?.slice(0, 1) || user?.email?.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="hidden text-left sm:block">
                <span className="block text-xs font-medium">
                  {user?.displayName || 'Administrator'}
                </span>
                <span className="block max-w-40 truncate text-xs text-slate-500">
                  {user?.email}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>
            {userOpen && (
              <div className="absolute right-0 top-12 w-52 rounded-xl border bg-white p-1.5 shadow-xl">
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  onClick={() => void signOut()}
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-7 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
