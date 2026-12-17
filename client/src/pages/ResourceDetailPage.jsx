import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, User, Calendar, Flag, BadgeCheck } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { CONDITION_LABELS, formatDate, getTodayInputMin } from '../utils/formatters';

export default function ResourceDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [resource, setResource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [message, setMessage] = useState('');
  const [reqError, setReqError] = useState('');
  const [reqSuccess, setReqSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  async function loadResource() {
    setLoading(true);
    try {
      const { data } = await api.get(`/resources/${id}`);
      setResource(data.resource);
    } catch (err) {
      setError(getErrorMessage(err, 'Resource not found'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadResource();
  }, [id]);

  async function handleBorrowSubmit(e) {
    e.preventDefault();
    setReqError('');
    setReqSuccess('');

    if (!startDate || !endDate) {
      setReqError('Please select both start date and return date.');
      return;
    }
    if (endDate <= startDate) {
      setReqError('Expected return date must be after start date.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/requests', {
        resourceId: resource.id,
        startDate,
        endDate,
        message,
      });
      setReqSuccess('Borrowing request submitted! Track it in My Borrowings.');
      setStartDate('');
      setEndDate('');
      setMessage('');
    } catch (err) {
      setReqError(getErrorMessage(err, 'Could not submit request'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setReportMsg('');
    try {
      await api.post('/reports', {
        resourceId: resource.id,
        reason: reportReason,
        description: reportDesc,
      });
      setReportMsg('Listing report submitted. Thank you for helping keep the community safe.');
      setReportReason('');
      setReportDesc('');
      setShowReport(false);
    } catch (err) {
      setReportMsg(getErrorMessage(err, 'Failed to submit report'));
    }
  }

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading resource...</div>;
  if (error) return <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</div>;
  if (!resource) return null;

  const isOwner = user?.id === resource.ownerId;
  const minDate = getTodayInputMin();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {resource.imageUrl && (
            <img
              src={resource.imageUrl}
              alt={resource.title}
              className="mb-5 h-64 w-full rounded-xl object-cover"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              {resource.category?.name}
            </span>
            <StatusBadge status={resource.status} />
          </div>

          <h1 className="mt-2 text-2xl font-bold text-slate-900">{resource.title}</h1>
          <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{resource.description}</p>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-sm text-slate-600 sm:grid-cols-2">
            <p>
              <span className="font-medium text-slate-900">Condition:</span>{' '}
              {CONDITION_LABELS[resource.condition] || resource.condition}
            </p>
            <p>
              <span className="font-medium text-slate-900">Pricing:</span>{' '}
              {resource.dailyRate > 0 ? `₹${resource.dailyRate}/day` : 'Free Share'} · Refundable
              Deposit: ₹{resource.depositAmount ?? 100}
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-slate-400" />
              <span>{resource.location}</span>
            </p>
            <p className="flex flex-wrap items-center gap-1.5">
              <User className="h-4 w-4 text-slate-400" />
              <span>
                Owner: {resource.owner?.name}
                {resource.owner?.community ? ` (${resource.owner.community})` : ''}
              </span>
              {resource.owner?.isCommunityVerified && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified Member
                </span>
              )}
            </p>
          </div>

          {resource.sharingInstructions && (
            <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm">
              <p className="font-semibold text-slate-800">Sharing Instructions</p>
              <p className="mt-1 text-slate-600">{resource.sharingInstructions}</p>
            </div>
          )}

          {resource.borrowRequests?.length > 0 && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="flex items-center gap-1.5 font-semibold text-amber-900">
                <Calendar className="h-4 w-4" /> Reserved / Active Dates
              </p>
              <ul className="mt-2 space-y-1 text-xs text-amber-800">
                {resource.borrowRequests.map((b) => (
                  <li key={b.id}>
                    {formatDate(b.startDate)} to {formatDate(b.endDate)} ({b.status})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isOwner && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowReport((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-rose-600"
              >
                <Flag className="h-3.5 w-3.5" /> Report inappropriate listing
              </button>

              {reportMsg && (
                <p className="mt-2 text-xs font-medium text-emerald-700">{reportMsg}</p>
              )}

              {showReport && (
                <form onSubmit={handleReportSubmit} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Reason (e.g. Misleading description)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                    placeholder="Additional details (optional)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Submit Report
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
        <h2 className="text-lg font-bold text-slate-900">Request to Borrow</h2>

        {isOwner ? (
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <p>This is your own listing. You can edit it or manage incoming requests.</p>
            <button
              type="button"
              onClick={() => navigate(`/resources/${resource.id}/edit`)}
              className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Edit Listing
            </button>
          </div>
        ) : resource.status !== 'AVAILABLE' ? (
          <p className="mt-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-600">
            This resource is currently marked as unavailable.
          </p>
        ) : (
          <form onSubmit={handleBorrowSubmit} className="mt-4 space-y-4">
            {reqError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{reqError}</div>
            )}
            {reqSuccess && (
              <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {reqSuccess}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700">Start Date *</label>
              <input
                type="date"
                required
                min={minDate}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Expected Return Date *</label>
              <input
                type="date"
                required
                min={startDate || minDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Message to Owner</label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share pickup timing or purpose..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Borrow Request'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
