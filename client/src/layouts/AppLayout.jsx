import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  LayoutDashboard,
  LogOut,
  Package,
  PlusCircle,
  Inbox,
  BookOpen,
  User,
  Menu,
  X,
  IndianRupee,
  MessageSquare,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const navClass = ({ isActive }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export default function AppLayout() {
  const { user, logout, viewMode, setViewMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    setNotifOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    function handleOutsideClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setNotifOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  function switchMode(mode) {
    setViewMode(mode);
    const borrowerOnly = ['/explore', '/my-borrowings'];
    const lenderOnly = ['/resources/new', '/my-listings', '/incoming-requests', '/earnings'];
    if (mode === 'borrower' && lenderOnly.some((p) => location.pathname.startsWith(p))) {
      navigate('/explore');
    } else if (mode === 'lender' && borrowerOnly.some((p) => location.pathname.startsWith(p))) {
      navigate('/my-listings');
    }
  }

  async function fetchNotifications() {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // Ignore notification fetch failure
    }
  }

  useEffect(() => {
    fetchNotifications();
  }, [user]);

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: new Date().toISOString() })));
    } catch {
      // Ignore
    }
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const links = (
    <>
      <NavLink to="/dashboard" className={navClass} onClick={() => setMobileOpen(false)}>
        <LayoutDashboard className="h-4 w-4" /> Dashboard
      </NavLink>
      {viewMode === 'borrower' ? (
        <>
          <NavLink to="/explore" className={navClass} onClick={() => setMobileOpen(false)}>
            <Compass className="h-4 w-4" /> Explore
          </NavLink>
          <NavLink to="/my-borrowings" className={navClass} onClick={() => setMobileOpen(false)}>
            <BookOpen className="h-4 w-4" /> My Borrowings
          </NavLink>
        </>
      ) : (
        <>
          <NavLink to="/resources/new" className={navClass} onClick={() => setMobileOpen(false)}>
            <PlusCircle className="h-4 w-4" /> Add Resource
          </NavLink>
          <NavLink to="/my-listings" className={navClass} onClick={() => setMobileOpen(false)}>
            <Package className="h-4 w-4" /> Inventory
          </NavLink>
          <NavLink to="/incoming-requests" className={navClass} onClick={() => setMobileOpen(false)}>
            <Inbox className="h-4 w-4" /> Bookings
          </NavLink>
          <NavLink to="/earnings" className={navClass} onClick={() => setMobileOpen(false)}>
            <IndianRupee className="h-4 w-4" /> Earnings
          </NavLink>
        </>
      )}
      <NavLink to="/messages" className={navClass} onClick={() => setMobileOpen(false)}>
        <MessageSquare className="h-4 w-4" /> Messages
      </NavLink>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link
              to="/dashboard"
              className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900"
            >
              <BrandLogo className="h-7 w-7" />
              <span>ShareSpace</span>
            </Link>
            <nav className="hidden items-center gap-1 lg:flex">{links}</nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchMode('borrower')}
                className={`rounded-md px-2.5 py-1 transition ${
                  viewMode === 'borrower'
                    ? 'bg-white text-indigo-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Borrower
              </button>
              <button
                type="button"
                onClick={() => switchMode('lender')}
                className={`rounded-md px-2.5 py-1 transition ${
                  viewMode === 'lender'
                    ? 'bg-white text-indigo-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lender
              </button>
            </div>

            {user?.accountStatus === 'SUSPENDED' && (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                Suspended
              </span>
            )}

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  if (!notifOpen) fetchNotifications();
                }}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-indigo-600 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">No notifications yet</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-lg p-2 text-xs ${
                            n.readAt ? 'bg-slate-50 text-slate-600' : 'bg-indigo-50 text-slate-900'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:flex"
            >
              <User className="h-4 w-4" />
              <span>{user?.name}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:flex"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-1">
              {links}
              <NavLink to="/profile" className={navClass} onClick={() => setMobileOpen(false)}>
                <User className="h-4 w-4" /> Profile
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
