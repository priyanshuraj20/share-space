import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, KeyRound } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { formatDate, getTodayInputMin } from '../utils/formatters';

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'active', label: 'Active' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'history', label: 'History' },
];

export default function IncomingRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pickupTargetId, setPickupTargetId] = useState('');
  const [pickupPin, setPickupPin] = useState('');
  const [busyId, setBusyId] = useState('');

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/requests/received');
      setRequests(data.requests || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load bookings'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function runAction(id, action, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError('');
    setSuccess('');
    setBusyId(id);
    try {
      const { data } = await api.patch(`/requests/${id}/${action}`);
      await load();
      setSuccess(
        action === 'generate-return-pin'
          ? `Return PIN generated: ${data.request.returnPin}`
          : `Booking updated to ${data.request.status}.`
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Action failed'));
    } finally {
      setBusyId('');
    }
  }

  async function handleVerifyPickup(e, id) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusyId(id);
    try {
      await api.patch(`/requests/${id}/verify-pickup`, { pin: pickupPin.trim() });
      setPickupTargetId('');
      setPickupPin('');
      await load();
      setSuccess('Pickup PIN verified! Booking is now BORROWED.');
    } catch (err) {
      setError(getErrorMessage(err, 'PIN verification failed'));
    } finally {
      setBusyId('');
    }
  }

  const today = getTodayInputMin();

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      const startStr = formatDate(r.startDate);
      if (tab === 'pending') return r.status === 'PENDING';
      if (tab === 'active') {
        return (
          r.status === 'BORROWED' ||
          (['APPROVED', 'CONFIRMED'].includes(r.status) && startStr <= today)
        );
      }
      if (tab === 'upcoming') {
        return ['APPROVED', 'CONFIRMED'].includes(r.status) && startStr > today;
      }
      if (tab === 'history') return ['RETURNED', 'REJECTED', 'CANCELLED'].includes(r.status);
      return true;
    });
  }, [requests, tab, today]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bookings</h1>
        <p className="text-sm text-slate-500">
          Approve requests, verify borrower handover PIN at pickup, and issue return PIN
        </p>
      </div>

      <div className="flex gap-6 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`border-b-2 pb-2.5 text-sm font-medium transition ${
              tab === t.key
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {success && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading bookings...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <p className="text-base font-semibold text-slate-800">
            No bookings found for &ldquo;{tab}&rdquo;
          </p>
          <p className="mt-1 text-sm text-slate-500">
            When you receive or manage requests in this stage, they will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{r.resource?.title}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Borrower: <span className="font-medium">{r.borrower?.name}</span> ({r.borrower?.email})
                  </p>
                  <p className="text-xs text-slate-500">
                    Dates: {formatDate(r.startDate)} → {formatDate(r.endDate)}
                  </p>
                  {r.message && <p className="text-xs italic text-slate-500">&ldquo;{r.message}&rdquo;</p>}

                  {r.status === 'BORROWED' && r.returnPin && (
                    <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800">
                      <KeyRound className="h-3.5 w-3.5" />
                      Return PIN: <span className="font-mono text-sm tracking-widest">{r.returnPin}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/messages?booking=${r.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Message
                  </Link>

                  {r.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          runAction(
                            r.id,
                            'approve',
                            'Approve this request? Overlapping pending requests will be auto-rejected.'
                          )
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => runAction(r.id, 'reject', 'Reject this borrow request?')}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {r.status === 'APPROVED' && (
                    <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                      Awaiting Borrower Deposit
                    </span>
                  )}

                  {r.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickupTargetId(pickupTargetId === r.id ? '' : r.id);
                        setPickupPin('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Verify Pickup PIN
                    </button>
                  )}

                  {r.status === 'BORROWED' && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => runAction(r.id, 'generate-return-pin')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" />{' '}
                      {r.returnPin ? 'Regenerate Return PIN' : 'Generate Return PIN'}
                    </button>
                  )}
                </div>
              </div>

              {r.status === 'CONFIRMED' && pickupTargetId === r.id && (
                <form
                  onSubmit={(e) => handleVerifyPickup(e, r.id)}
                  className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    pattern="\d{6}"
                    value={pickupPin}
                    onChange={(e) => setPickupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter borrower 6-digit PIN"
                    className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={busyId === r.id || pickupPin.length !== 6}
                    className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Confirm Pickup
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
