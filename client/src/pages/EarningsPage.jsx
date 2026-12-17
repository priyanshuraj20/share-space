import { useEffect, useState } from 'react';
import { IndianRupee, CheckCircle2, Clock } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function EarningsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/earnings')
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load earnings')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading earnings...</div>;

  const summary = data?.summary || {
    completedRevenue: 0,
    activeExpectedRevenue: 0,
    completedCount: 0,
    activeCount: 0,
  };
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Earnings & Sharing Summary</h1>
        <p className="text-sm text-slate-500">
          Real database summary of completed and active bookings on your listings (₹0 = Free Community Share)
        </p>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>COMPLETED EARNINGS</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">₹{summary.completedRevenue}</p>
          <p className="mt-1 text-xs text-slate-500">From returned bookings</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>ACTIVE / EXPECTED</span>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-indigo-600">₹{summary.activeExpectedRevenue}</p>
          <p className="mt-1 text-xs text-slate-500">Approved & ongoing bookings</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>COMPLETED SHARES</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.completedCount}</p>
          <p className="mt-1 text-xs text-slate-500">Successfully returned</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>ACTIVE BOOKINGS</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.activeCount}</p>
          <p className="mt-1 text-xs text-slate-500">Currently in progress</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Booking Breakdown</h2>
        </div>
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No approved or completed bookings yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Borrower</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{item.resourceTitle}</td>
                    <td className="px-4 py-3 text-slate-600">{item.borrowerName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(item.startDate)} → {formatDate(item.endDate)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.days}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.dailyRate > 0 ? `₹${item.dailyRate}/day` : 'Free'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">₹{item.totalAmount}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
