import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';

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
  critical: 'bg-red-500/10 text-red-300 border-red-500/30',
  high: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  medium: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  low: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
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
      const healthRes = await api.get('/predictions/health');
      setMlHealth(healthRes.data);
    } catch {
      setMlHealth({ status: 'offline' });
    }

    try {
      const res = await api.get('/predictions');
      setData(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Could not load predictions.'
      );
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

      const res = await api.post('/predictions/simulate', payload);
      setSimResult(res.data);
    } catch (err) {
      setSimError(
        err.response?.data?.message ||
          err.message ||
          'Could not run simulation.'
      );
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
          <h1 className="text-2xl font-bold text-slate-100">
            Restocking Predictions
          </h1>
          <p className="text-sm text-slate-400">
            Estimated depletion timelines, waste-risk alerts, and restock dates for your pantry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              isOnline
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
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
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300">
              R² {mlHealth.metrics.r2_score} · MAE {mlHealth.metrics.mae_days}d
            </span>
          )}

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Items Analysed
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-100">
            {summary.total_items}
          </p>
        </div>
        <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-orange-300">
            Restock Soon
          </p>
          <p className="mt-1 text-2xl font-bold text-orange-200">
            {summary.restock_needed_count}
          </p>
        </div>
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-red-300">
            Waste Risk
          </p>
          <p className="mt-1 text-2xl font-bold text-red-200">
            {summary.waste_risk_count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Household Size
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-100">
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
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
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
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none sm:w-64"
        />
      </div>

      {/* Predictions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading consumption predictions...
          </div>
        ) : filteredPredictions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {predictions.length === 0
              ? 'No pantry items found yet. Add items in Inventory to generate predictions.'
              : 'No items match the current filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-left text-sm">
              <thead className="bg-slate-950/70 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Runway</th>
                  <th className="px-4 py-3">Daily Rate</th>
                  <th className="px-4 py-3">Depletes / Restock</th>
                  <th className="px-4 py-3">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredPredictions.map((item, idx) => (
                  <tr
                    key={item.item_id || `${item.name}-${idx}`}
                    className="hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-200">{item.name}</p>
                      <p className="text-xs text-slate-400">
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
                          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                            Waste Risk
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-200">
                      {item.days_remaining}d left
                      {item.days_until_expiry != null && (
                        <p className="text-xs font-normal text-slate-400">
                          Exp: {item.days_until_expiry}d
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {item.daily_consumption_rate} {item.unit}/day
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      <p>Depletes: {formatDate(item.predicted_depletion_date)}</p>
                      <p className="font-medium text-slate-200">
                        Restock by: {formatDate(item.recommended_restock_date)}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-400">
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
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-100">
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
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <select
            value={simForm.category}
            onChange={(e) =>
              setSimForm({ ...simForm, category: e.target.value })
            }
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={simForm.unit}
              onChange={(e) => setSimForm({ ...simForm, unit: e.target.value })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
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
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <input
            type="date"
            value={simForm.expiryDate}
            onChange={(e) =>
              setSimForm({ ...simForm, expiryDate: e.target.value })
            }
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 [color-scheme:dark] focus:border-emerald-500 focus:outline-none"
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
          <p className="mt-3 text-sm text-red-300">{simError}</p>
        )}

        {simResult && (
          <div className="mt-4 rounded-lg border border-slate-700 bg-slate-950/70 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-200">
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
                <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                  Waste Risk
                </span>
              )}
            </div>
            <p className="mt-2 text-slate-300">
              Estimated duration: <strong>{simResult.days_to_deplete} days</strong>{' '}
              ({simResult.daily_consumption_rate} {simResult.unit}/day) · Depletes{' '}
              <strong>{formatDate(simResult.predicted_depletion_date)}</strong> ·
              Restock by{' '}
              <strong>{formatDate(simResult.recommended_restock_date)}</strong>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {simResult.recommendation}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
