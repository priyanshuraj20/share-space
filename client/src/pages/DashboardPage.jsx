import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Compass, Package, Inbox, BookOpen, IndianRupee, MessageSquare } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, viewMode } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard/stats')
      .then(({ data }) => setStats(data.stats))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load dashboard')))
      .finally(() => setLoading(false));
  }, []);

  const isBorrower = viewMode === 'borrower';

  const cards = stats
    ? isBorrower
      ? [
          { label: 'Pending Requests', value: stats.pendingOutgoing, color: 'text-amber-600' },
          { label: 'Active Borrowings', value: stats.currentlyBorrowed, color: 'text-indigo-600' },
          {
            label: 'Overdue Items',
            value: stats.overdueResources,
            color: stats.overdueResources > 0 ? 'text-rose-600' : 'text-slate-900',
          },
          { label: 'Completed Returns', value: stats.completedReturns, color: 'text-emerald-700' },
        ]
      : [
          { label: 'Total Listed Resources', value: stats.totalListed, color: 'text-slate-900' },
          { label: 'Available Resources', value: stats.availableResources, color: 'text-emerald-600' },
          { label: 'Pending Requests', value: stats.pendingIncoming, color: 'text-amber-600' },
          { label: 'Currently Borrowed', value: stats.currentlyBorrowed, color: 'text-indigo-600' },
          {
            label: 'Overdue Resources',
            value: stats.overdueResources,
            color: stats.overdueResources > 0 ? 'text-rose-600' : 'text-slate-900',
          },
          { label: 'Completed Returns', value: stats.completedReturns, color: 'text-emerald-700' },
        ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isBorrower ? 'Borrower Dashboard' : 'Lender Dashboard'} — {user?.name}
        </h1>
        <p className="text-sm text-slate-500">
          {user?.community ? `${user.community} · ` : ''}
          {isBorrower
            ? 'Discover items, track your borrow requests, and complete returns'
            : 'Manage your listed inventory, approve bookings, and track earnings'}
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div
          className={`grid grid-cols-2 gap-4 ${
            isBorrower ? 'sm:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-6'
          }`}
        >
          {Array.from({ length: isBorrower ? 4 : 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : (
        <div
          className={`grid grid-cols-2 gap-4 ${
            isBorrower ? 'sm:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-6'
          }`}
        >
          {cards.map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
            >
              <p className="text-xs font-medium text-slate-500">{c.label}</p>
              <p className={`mt-2 text-2xl font-bold ${c.color}`}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          {isBorrower ? 'Borrower Quick Actions' : 'Lender Quick Actions'}
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          {isBorrower ? (
            <>
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Compass className="h-4 w-4" /> Explore Resources
              </Link>
              <Link
                to="/my-borrowings"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <BookOpen className="h-4 w-4" /> My Borrowings
              </Link>
              <Link
                to="/messages"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <MessageSquare className="h-4 w-4" /> Messages
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/resources/new"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <PlusCircle className="h-4 w-4" /> Add Resource
              </Link>
              <Link
                to="/my-listings"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Package className="h-4 w-4" /> Inventory
              </Link>
              <Link
                to="/incoming-requests"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Inbox className="h-4 w-4" /> Bookings
              </Link>
              <Link
                to="/earnings"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <IndianRupee className="h-4 w-4" /> Earnings
              </Link>
              <Link
                to="/messages"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <MessageSquare className="h-4 w-4" /> Messages
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
