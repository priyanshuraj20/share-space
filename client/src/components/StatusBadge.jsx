const STYLES = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800',
  UNAVAILABLE: 'bg-slate-200 text-slate-700',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  SUSPENDED: 'bg-rose-100 text-rose-800',
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-blue-100 text-blue-800',
  CONFIRMED: 'bg-cyan-100 text-cyan-800',
  PAID: 'bg-emerald-100 text-emerald-800',
  REFUNDED: 'bg-teal-100 text-teal-800',
  BORROWED: 'bg-indigo-100 text-indigo-800',
  RETURN_REQUESTED: 'bg-purple-100 text-purple-800',
  RETURNED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
  OPEN: 'bg-amber-100 text-amber-800',
  RESOLVED: 'bg-emerald-100 text-emerald-800',
  DISMISSED: 'bg-slate-200 text-slate-700',
};

export default function StatusBadge({ status }) {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {String(status || '').replace('_', ' ')}
    </span>
  );
}
