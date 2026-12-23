import { useCallback, useEffect, useMemo, useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000').replace(
  /\/$/,
  ''
);

const CATEGORIES = [
  'Dairy',
  'Vegetables',
  'Fruits',
  'Grains & Pulses',
  'Bakery',
  'Beverages',
  'Spices & Oils',
  'Meat & Seafood',
  'Packaged Foods',
  'Other',
];

const UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'packs', 'bottles'];

const URGENCY_STYLES = {
  critical: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'critical', label: 'Critical' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
  { key: 'waste', label: 'Waste Risk' },
];

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export default function Predictions() {
  const [mlHealth, setMlHealth] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [simForm, setSimForm] = useState({
    name: 'Fresh Milk',
    category: 'Dairy',
    quantity: '2',
    unit: 'L',
    household_size: '3',
    expiryDate: '',
  });
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const healthRes = await fetch(`${API_BASE}/api/predictions/health`);
      const healthJson = await healthRes.json().catch(() => null);
      setMlHealth(healthJson);
    } catch {
      setMlHealth({ status: 'offline' });
    }

    try {
      const res = await fetch(`${API_BASE}/api/predictions`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json.message || `Request failed (${res.status})`);
      }
      setData(json);
    } catch (err) {
      setError(err.message || 'Could not load predictions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const predictions = data?.predictions || [];
  const summary = data?.summary || {
    total_items: 0,
    critical_count: 0,
    high_count: 0,
    medium_count: 0,
    low_count: 0,
    waste_risk_count: 0,
    restock_needed_count: 0,
  };

  const filteredPredictions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return predictions.filter((item) => {
      if (filter === 'waste' && !item.waste_risk) return false;
      if (filter !== 'all' && filter !== 'waste' && item.urgency !== filter) {
        return false;
      }
      if (!query) return true;
      return (
        item.name?.toLowerCase().includes(query) ||
        item.category?.toLowerCase().includes(query)
      );
    });
  }, [predictions, filter, search]);

  const handleSimulate = async (e) => {
    e.preventDefault();
    setSimError('');
    setSimResult(null);

    const qty = Number(simForm.quantity);
    if (!qty || qty <= 0) {
      setSimError('Enter a valid quantity greater than zero.');
      return;
    }

    setSimLoading(true);
    try {
      const payload = {
        name: simForm.name.trim() || 'Test Item',
        category: simForm.category,
        quantity: qty,
        unit: simForm.unit,
        household_size: Number(simForm.household_size) || 2,
        ...(simForm.expiryDate ? { expiryDate: simForm.expiryDate } : {}),
      };

      const res = await fetch(`${API_BASE}/api/predictions/simulate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json.message || 'Simulation failed.');
      }
      setSimResult(json);
    } catch (err) {
      setSimError(err.message || 'Could not run simulation.');
    } finally {
      setSimLoading(false);
    }
  };

  const isOnline = mlHealth?.status === 'ok' && mlHealth?.model_loaded;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Restocking Predictions
          </h1>
          <p className="text-sm text-slate-600">
            Estimated depletion timelines, waste-risk alerts, and restock dates for your pantry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              isOnline
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            {isOnline ? 'ML Service Online' : 'ML Service Offline'}
          </span>

          {mlHealth?.metrics?.r2_score != null && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
              R² {mlHealth.metrics.r2_score} · MAE {mlHealth.metrics.mae_days}d
            </span>
          )}

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Items Analysed
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {summary.total_items}
          </p>
        </div>
        <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-orange-700">
            Restock Soon
          </p>
          <p className="mt-1 text-2xl font-bold text-orange-800">
            {summary.restock_needed_count}
          </p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-red-700">
            Waste Risk
          </p>
          <p className="mt-1 text-2xl font-bold text-red-800">
            {summary.waste_risk_count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Household Size
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data?.household_size ?? '—'}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filter === f.key
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search item or category..."
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none sm:w-64"
        />
      </div>

      {/* Predictions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading consumption predictions...
          </div>
        ) : filteredPredictions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {predictions.length === 0
              ? 'No pantry items found yet. Add items in Inventory to generate predictions.'
              : 'No items match the current filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Runway</th>
                  <th className="px-4 py-3">Daily Rate</th>
                  <th className="px-4 py-3">Depletes / Restock</th>
                  <th className="px-4 py-3">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPredictions.map((item, idx) => (
                  <tr
                    key={item.item_id || `${item.name}-${idx}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.category} · {item.quantity} {item.unit}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            URGENCY_STYLES[item.urgency] || URGENCY_STYLES.low
                          }`}
                        >
                          {item.urgency}
                        </span>
                        {item.waste_risk && (
                          <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                            Waste Risk
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.days_remaining}d left
                      {item.days_until_expiry != null && (
                        <p className="text-xs font-normal text-slate-500">
                          Exp: {item.days_until_expiry}d
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {item.daily_consumption_rate} {item.unit}/day
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p>Depletes: {formatDate(item.predicted_depletion_date)}</p>
                      <p className="font-medium text-slate-900">
                        Restock by: {formatDate(item.recommended_restock_date)}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-600">
                      {item.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* What-If Simulator */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          What-If Consumption Simulator
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Preview how fast any item would run out without adding it to your pantry.
        </p>

        <form
          onSubmit={handleSimulate}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="text"
            placeholder="Item name"
            value={simForm.name}
            onChange={(e) => setSimForm({ ...simForm, name: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          />

          <select
            value={simForm.category}
            onChange={(e) =>
              setSimForm({ ...simForm, category: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Qty"
              value={simForm.quantity}
              onChange={(e) =>
                setSimForm({ ...simForm, quantity: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
            <select
              value={simForm.unit}
              onChange={(e) => setSimForm({ ...simForm, unit: e.target.value })}
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm focus:border-slate-500 focus:outline-none"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <input
            type="number"
            min="1"
            max="20"
            placeholder="Household"
            value={simForm.household_size}
            onChange={(e) =>
              setSimForm({ ...simForm, household_size: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          />

          <input
            type="date"
            value={simForm.expiryDate}
            onChange={(e) =>
              setSimForm({ ...simForm, expiryDate: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={simLoading}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {simLoading ? 'Predicting...' : 'Simulate'}
          </button>
        </form>

        {simError && (
          <p className="mt-3 text-sm text-red-600">{simError}</p>
        )}

        {simResult && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">
                {simResult.name} ({simResult.quantity} {simResult.unit})
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                  URGENCY_STYLES[simResult.urgency] || URGENCY_STYLES.low
                }`}
              >
                {simResult.urgency}
              </span>
              {simResult.waste_risk && (
                <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                  Waste Risk
                </span>
              )}
            </div>
            <p className="mt-2 text-slate-700">
              Estimated duration: <strong>{simResult.days_to_deplete} days</strong>{' '}
              ({simResult.daily_consumption_rate} {simResult.unit}/day) · Depletes{' '}
              <strong>{formatDate(simResult.predicted_depletion_date)}</strong> ·
              Restock by{' '}
              <strong>{formatDate(simResult.recommended_restock_date)}</strong>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {simResult.recommendation}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
