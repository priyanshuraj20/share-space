import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Pause, Play, Trash2, Search, Package } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { CONDITION_LABELS } from '../utils/formatters';

const TABS = [
  { key: 'all', label: 'All Items' },
  { key: 'active', label: 'Active Items' },
  { key: 'borrowed', label: 'Borrowed Items' },
  { key: 'paused', label: 'Paused' },
];

export default function MyListingsPage() {
  const [resources, setResources] = useState([]);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/resources/my');
      setResources(data.resources || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load inventory'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function togglePause(r) {
    setError('');
    const nextStatus = r.status === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    try {
      const { data } = await api.put(`/resources/${r.id}`, { status: nextStatus });
      setResources((prev) =>
        prev.map((item) =>
          item.id === r.id ? { ...data.resource, borrowRequests: item.borrowRequests } : item
        )
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update status'));
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this resource listing?')) return;
    setError('');
    try {
      await api.delete(`/resources/${id}`);
      setResources((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(getErrorMessage(err, 'Could not delete resource'));
    }
  }

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      const isBorrowed = (r.borrowRequests?.length || 0) > 0;
      if (tab === 'active' && r.status !== 'AVAILABLE') return false;
      if (tab === 'paused' && r.status !== 'UNAVAILABLE') return false;
      if (tab === 'borrowed' && !isBorrowed) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [resources, tab, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
          <p className="text-sm text-slate-500">Manage, pause, and track your shared resources</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <Link
            to="/resources/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> New Item
          </Link>
        </div>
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

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading inventory...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No items found in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const isActive = r.status === 'AVAILABLE';
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-4">
                  {r.imageUrl ? (
                    <img
                      src={r.imageUrl}
                      alt={r.title}
                      className="h-16 w-16 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                      <Package className="h-7 w-7" />
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/resources/${r.id}`}
                        className="text-base font-bold text-slate-900 hover:text-indigo-600"
                      >
                        {r.title}
                      </Link>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isActive ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                        {r.category?.name}
                      </span>
                      <span className="font-semibold text-slate-700">
                        {r.dailyRate > 0 ? `₹${r.dailyRate}/DAY` : 'Free Share'}
                      </span>
                      <span>· {CONDITION_LABELS[r.condition]}</span>
                      <span>· {r.location}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
                  <Link
                    to={`/resources/${r.id}/edit`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => togglePause(r)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
                  >
                    {isActive ? (
                      <>
                        <Pause className="h-4 w-4" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" /> Resume
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
