import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, RefreshCw, Star, X, CreditCard } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

const TABS = [
  { key: 'active', label: 'Active' },
  { key: 'pending', label: 'Pending' },
  { key: 'history', label: 'History' },
];

export default function MyBorrowingsPage() {
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [returnModalReq, setReturnModalReq] = useState(null);
  const [returnPin, setReturnPin] = useState('');
  const [modalError, setModalError] = useState('');

  const [ratingTargetId, setRatingTargetId] = useState('');
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [busyId, setBusyId] = useState('');

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/requests/my');
      setRequests(data.requests || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load borrowings'));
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
        action === 'regenerate-handover-pin'
          ? `New Handover PIN generated: ${data.request.handoverPin}`
          : `Updated status to ${data.request.status}.`
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Action failed'));
    } finally {
      setBusyId('');
    }
  }

  async function handleCompleteReturn(e) {
    e.preventDefault();
    if (!returnModalReq) return;
    setModalError('');
    setBusyId(returnModalReq.id);
    try {
      await api.patch(`/requests/${returnModalReq.id}/complete-return`, { pin: returnPin.trim() });
      setReturnModalReq(null);
      setReturnPin('');
      await load();
      setSuccess('Return completed! Item is now marked as RETURNED.');
    } catch (err) {
      setModalError(getErrorMessage(err, 'Return PIN verification failed'));
    } finally {
      setBusyId('');
    }
  }

  async function handleSubmitReview(e, id) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusyId(id);
    try {
      await api.post(`/requests/${id}/review`, { rating: ratingValue, comment: ratingComment });
      setRatingTargetId('');
      setRatingValue(5);
      setRatingComment('');
      await load();
      setSuccess('Thank you! Your rating has been saved.');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not submit rating'));
    } finally {
      setBusyId('');
    }
  }

  async function handlePayDeposit(r) {
    setError('');
    setSuccess('');
    if (!window.Razorpay) {
      setError('Razorpay checkout script failed to load. Please refresh and try again.');
      return;
    }
    setBusyId(r.id);
    try {
      const { data } = await api.post('/payments/create-order', { requestId: r.id });
      const key = import.meta.env.VITE_RAZORPAY_KEY_ID || data.keyId;

      const rzp = new window.Razorpay({
        key,
        amount: data.amount,
        currency: data.currency,
        name: 'ShareSpace',
        description: `Refundable deposit for ${r.resource?.title}`,
        order_id: data.orderId,
        handler: async (response) => {
          try {
            await api.post('/payments/verify', {
              requestId: r.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            await load();
            setSuccess('Deposit paid! Your 6-digit Handover PIN is now unlocked.');
          } catch (verifyErr) {
            setError(getErrorMessage(verifyErr, 'Payment verification failed'));
          }
        },
        theme: { color: '#4f46e5' },
      });

      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Razorpay payment failed');
      });
      rzp.open();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not initiate payment'));
    } finally {
      setBusyId('');
    }
  }

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (tab === 'active') return ['APPROVED', 'CONFIRMED', 'BORROWED'].includes(r.status);
      if (tab === 'pending') return r.status === 'PENDING';
      if (tab === 'history') return ['RETURNED', 'REJECTED', 'CANCELLED'].includes(r.status);
      return true;
    });
  }, [requests, tab]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Borrowings</h1>
        <p className="text-sm text-slate-500">
          Share your Handover PIN at pickup, and enter the Owner&apos;s Return PIN when returning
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
        <div className="py-12 text-center text-sm text-slate-500">Loading borrowings...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No borrowings in &ldquo;{tab}&rdquo;.{' '}
          <Link to="/explore" className="font-semibold text-indigo-600 hover:underline">
            Explore resources
          </Link>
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
                    <Link
                      to={`/resources/${r.resourceId}`}
                      className="font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {r.resource?.title}
                    </Link>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Owner: {r.owner?.name} · {r.resource?.location}
                  </p>
                  <p className="text-xs text-slate-500">
                    Dates: {formatDate(r.startDate)} → {formatDate(r.endDate)}
                  </p>

                  {r.status === 'CONFIRMED' && r.paymentStatus === 'PAID' && r.handoverPin && (
                    <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800">
                      <KeyRound className="h-3.5 w-3.5" />
                      Handover PIN:{' '}
                      <span className="font-mono text-sm tracking-widest">{r.handoverPin}</span>
                    </div>
                  )}

                  {r.status === 'RETURNED' && r.paymentStatus === 'REFUNDED' && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                      Deposit Refunded {r.refundId ? `(${r.refundId})` : ''}
                    </div>
                  )}

                  {r.status === 'RETURNED' && r.review && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      Rated {r.review.rating}/5
                      {r.review.comment ? ` — "${r.review.comment}"` : ''}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/messages?booking=${r.id}`}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Message
                  </Link>

                  {['PENDING', 'APPROVED', 'CONFIRMED'].includes(r.status) && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => runAction(r.id, 'cancel', 'Cancel this borrow request?')}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Cancel Request
                    </button>
                  )}

                  {r.status === 'APPROVED' && r.paymentStatus !== 'PAID' && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handlePayDeposit(r)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Pay Deposit & Confirm
                    </button>
                  )}

                  {r.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => runAction(r.id, 'regenerate-handover-pin')}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate PIN
                    </button>
                  )}

                  {r.status === 'BORROWED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReturnModalReq(r);
                        setReturnPin('');
                        setModalError('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Complete Return
                    </button>
                  )}

                  {r.status === 'RETURNED' && !r.review && (
                    <button
                      type="button"
                      onClick={() => {
                        setRatingTargetId(ratingTargetId === r.id ? '' : r.id);
                        setRatingValue(5);
                        setRatingComment('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                    >
                      <Star className="h-3.5 w-3.5" /> Rate Item / Owner
                    </button>
                  )}
                </div>
              </div>

              {r.status === 'RETURNED' && !r.review && ratingTargetId === r.id && (
                <form
                  onSubmit={(e) => handleSubmitReview(e, r.id)}
                  className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3"
                >
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingValue(star)}
                        className="p-0.5"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= ratingValue
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                    placeholder="Optional short feedback..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyId === r.id}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    Submit Rating
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {returnModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Complete Return</h2>
              <button
                type="button"
                onClick={() => setReturnModalReq(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Enter the 6-digit Return PIN provided by <strong>{returnModalReq.owner?.name}</strong>{' '}
              for <strong>{returnModalReq.resource?.title}</strong>.
            </p>

            {modalError && (
              <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCompleteReturn} className="mt-4 space-y-4">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                pattern="\d{6}"
                value={returnPin}
                onChange={(e) => setReturnPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit Return PIN"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center font-mono text-lg tracking-widest focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnModalReq(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === returnModalReq.id || returnPin.length !== 6}
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirm Return
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
