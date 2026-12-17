import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, User, BadgeCheck } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { CONDITION_LABELS } from '../utils/formatters';

export default function ExplorePage() {
  const { user } = useAuth();
  const [resources, setResources] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    categoryId: '',
    condition: '',
    community: '',
    myCommunity: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/resources/categories').then(({ data }) => setCategories(data.categories || []));
  }, []);

  async function fetchResources(currentFilters = filters) {
    setLoading(true);
    setError('');
    try {
      const params = {};
      Object.entries(currentFilters).forEach(([k, v]) => {
        if (typeof v === 'boolean') {
          if (v) params[k] = 'true';
        } else if (v && v.trim()) {
          params[k] = v.trim();
        }
      });
      const { data } = await api.get('/resources', { params });
      setResources(data.resources || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load resources'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchResources();
  }, []);

  function handleFilterSubmit(e) {
    e.preventDefault();
    fetchResources(filters);
  }

  function handleReset() {
    const empty = { search: '', categoryId: '', condition: '', community: '', myCommunity: false };
    setFilters(empty);
    fetchResources(empty);
  }

  function toggleMyCommunity() {
    const next = { ...filters, myCommunity: !filters.myCommunity };
    setFilters(next);
    fetchResources(next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Explore Resources</h1>
          <p className="text-sm text-slate-500">
            {user?.community
              ? `Showing ${user.community} items first`
              : 'Discover items shared by your community'}
          </p>
        </div>

        {user?.community && (
          <button
            type="button"
            onClick={toggleMyCommunity}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filters.myCommunity
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {filters.myCommunity ? `Showing: ${user.community}` : `My Community Only (${user.community})`}
          </button>
        )}
      </div>

      <form
        onSubmit={handleFilterSubmit}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="Search title or description..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <select
          value={filters.categoryId}
          onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={filters.condition}
          onChange={(e) => setFilters((f) => ({ ...f, condition: e.target.value }))}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Conditions</option>
          <option value="NEW">New</option>
          <option value="LIKE_NEW">Like New</option>
          <option value="GOOD">Good</option>
          <option value="FAIR">Fair</option>
        </select>

        <input
          type="text"
          value={filters.community}
          onChange={(e) => setFilters((f) => ({ ...f, community: e.target.value }))}
          placeholder="Community / Block..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Filter
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : resources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No resources match your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resources.map((r) => {
            const availLabel = r.isCurrentlyBorrowed
              ? 'Currently Borrowed'
              : r.status === 'AVAILABLE'
                ? 'Available'
                : 'Unavailable';
            const availClass = r.isCurrentlyBorrowed
              ? 'bg-indigo-100 text-indigo-800'
              : r.status === 'AVAILABLE'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-200 text-slate-700';

            return (
              <div
                key={r.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
              >
                <div>
                  {r.imageUrl && (
                    <img
                      src={r.imageUrl}
                      alt={r.title}
                      className="mb-3 h-40 w-full rounded-lg object-cover"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                      {r.category?.name}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${availClass}`}>
                      {availLabel}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">{r.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{r.description}</p>

                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    <p>Condition: {CONDITION_LABELS[r.condition] || r.condition}</p>
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {r.location}
                    </p>
                    <p className="flex flex-wrap items-center gap-1">
                      <User className="h-3.5 w-3.5" /> {r.owner?.name}
                      {r.owner?.community ? ` (${r.owner.community})` : ''}
                      {r.owner?.isCommunityVerified && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <BadgeCheck className="h-3 w-3" /> Verified Member
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/resources/${r.id}`}
                  className="mt-4 block rounded-lg bg-slate-900 py-2 text-center text-sm font-medium text-white hover:bg-slate-800"
                >
                  View Details
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
