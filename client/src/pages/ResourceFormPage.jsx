import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

export default function ResourceFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    categoryId: '',
    condition: 'GOOD',
    location: '',
    imageUrl: '',
    sharingInstructions: '',
    dailyRate: 0,
    status: 'AVAILABLE',
  });
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get('/resources/categories').then(({ data }) => {
      const cats = data.categories || [];
      setCategories(cats);
      if (!isEdit && cats.length > 0) {
        setForm((f) => ({ ...f, categoryId: f.categoryId || cats[0].id }));
      }
    });

    if (isEdit) {
      api
        .get(`/resources/${id}`)
        .then(({ data }) => {
          const r = data.resource;
          setForm({
            title: r.title,
            description: r.description,
            categoryId: r.categoryId,
            condition: r.condition,
            location: r.location,
            imageUrl: r.imageUrl || '',
            sharingInstructions: r.sharingInstructions || '',
            dailyRate: r.dailyRate ?? 0,
            status: r.status,
          });
        })
        .catch((err) => setError(getErrorMessage(err, 'Failed to load resource')))
        .finally(() => setLoading(false));
    }
  }, [id, isEdit]);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isEdit) {
        await api.put(`/resources/${id}`, form);
      } else {
        await api.post('/resources', form);
      }
      navigate('/my-listings');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save resource'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading...</div>;

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">
        {isEdit ? 'Edit Resource' : 'Add New Resource'}
      </h1>
      <p className="mt-1 text-sm text-slate-500">Share an item with your community</p>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700">Title *</label>
          <input
            type="text"
            required
            minLength={2}
            value={form.title}
            onChange={(e) => update('title', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="e.g. Casio Scientific Calculator"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Description *</label>
          <textarea
            rows={3}
            required
            minLength={5}
            value={form.description}
            onChange={(e) => update('description', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Category *</label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => update('categoryId', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Condition *</label>
            <select
              value={form.condition}
              onChange={(e) => update('condition', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="NEW">New</option>
              <option value="LIKE_NEW">Like New</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Location *</label>
            <input
              type="text"
              required
              minLength={2}
              value={form.location}
              onChange={(e) => update('location', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. North Campus Hostel"
            />
          </div>

          {isEdit && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Availability</label>
              <select
                value={form.status}
                onChange={(e) => update('status', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="AVAILABLE">Available</option>
                <option value="UNAVAILABLE">Unavailable</option>
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Daily Rate (₹/day, leave 0 for Free Community Share)
          </label>
          <input
            type="number"
            min={0}
            max={100000}
            value={form.dailyRate}
            onChange={(e) => update('dailyRate', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Image URL (optional)</label>
          <input
            type="url"
            value={form.imageUrl}
            onChange={(e) => update('imageUrl', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="https://..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Sharing Instructions</label>
          <textarea
            rows={2}
            value={form.sharingInstructions}
            onChange={(e) => update('sharingInstructions', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Pickup hours, care notes..."
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
