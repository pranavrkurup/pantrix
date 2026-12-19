import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  AlertTriangle,
  XCircle,
  TrendingUp,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Layers,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import ItemModal from '../components/ItemModal';

const getDaysRemaining = (expiryDate) => {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
};

const resolveStatus = (item) => {
  if (
    item.status === 'fresh' ||
    item.status === 'expiring_soon' ||
    item.status === 'expired'
  ) {
    return item.status;
  }
  const days = getDaysRemaining(item.expiryDate);
  if (days === null) return 'fresh';
  if (days < 0) return 'expired';
  if (days <= 3) return 'expiring_soon';
  return 'fresh';
};

const normalizeAnalytics = (data) => {
  if (!data) {
    return { consumed: 0, wasted: 0, efficiency: null, savedValue: 0 };
  }

  const logs = Array.isArray(data)
    ? data
    : Array.isArray(data.logs)
      ? data.logs
      : null;

  if (logs) {
    const consumedLogs = logs.filter((l) => l.status === 'consumed');
    const wastedLogs = logs.filter((l) => l.status === 'wasted');
    const total = consumedLogs.length + wastedLogs.length;
    const savedValue = consumedLogs.reduce(
      (sum, l) => sum + (Number(l.estimatedValue) || 0),
      0
    );
    return {
      consumed: consumedLogs.length,
      wasted: wastedLogs.length,
      efficiency: total > 0 ? Math.round((consumedLogs.length / total) * 100) : null,
      savedValue,
    };
  }

  const summary = data.summary || data;
  const consumed = Number(
    summary.consumedCount ?? summary.totalConsumed ?? summary.consumed ?? 0
  );
  const wasted = Number(
    summary.wastedCount ?? summary.totalWasted ?? summary.wasted ?? 0
  );
  const total = consumed + wasted;
  const rawEfficiency =
    summary.efficiencyRate ?? summary.efficiency ?? summary.consumptionRate;
  const efficiency =
    rawEfficiency !== undefined && rawEfficiency !== null
      ? Math.round(Number(rawEfficiency))
      : total > 0
        ? Math.round((consumed / total) * 100)
        : null;
  const savedValue = Number(
    summary.estimatedSavings ?? summary.moneySaved ?? summary.consumedValue ?? 0
  );

  return { consumed, wasted, efficiency, savedValue };
};

export default function Dashboard() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [analytics, setAnalytics] = useState({
    consumed: 0,
    wasted: 0,
    efficiency: null,
    savedValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const invRes = await api.get('/inventory');
      const invList = Array.isArray(invRes.data)
        ? invRes.data
        : invRes.data.items || invRes.data.data || [];
      setItems(invList);

      try {
        const analyticsRes = await api.get('/analytics/summary');
        setAnalytics(normalizeAnalytics(analyticsRes.data));
      } catch (err) {
        if (err.response?.status === 404) {
          try {
            const fallbackRes = await api.get('/analytics');
            setAnalytics(normalizeAnalytics(fallbackRes.data));
          } catch {
            // Analytics logs not yet populated
          }
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load dashboard overview.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleQuickAdd = async (payload) => {
    setSubmitting(true);
    try {
      await api.post('/inventory', payload);
      setModalOpen(false);
      await fetchDashboardData();
    } finally {
      setSubmitting(false);
    }
  };

  const stats = useMemo(() => {
    return items.reduce(
      (acc, item) => {
        const status = resolveStatus(item);
        acc.total += 1;
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      },
      { total: 0, fresh: 0, expiring_soon: 0, expired: 0 }
    );
  }, [items]);

  const urgentAlerts = useMemo(() => {
    return items
      .filter((item) => {
        const status = resolveStatus(item);
        return status === 'expired' || status === 'expiring_soon';
      })
      .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate))
      .slice(0, 6);
  }, [items]);

  const categoryBreakdown = useMemo(() => {
    const counts = items.reduce((acc, item) => {
      const cat = item.category || 'Other';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [items]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Welcome back, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Household pantry overview for {user?.householdSize || 1}{' '}
            {(user?.householdSize || 1) === 1 ? 'member' : 'members'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchDashboardData}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Active Pantry Stock</span>
            <Package className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{stats.total}</p>
          <p className="mt-1 text-xs text-slate-400">
            {stats.fresh} fresh {stats.fresh === 1 ? 'item' : 'items'}
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-amber-300">
            <span>Expiring Soon (≤ 3 Days)</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-amber-400">
            {stats.expiring_soon}
          </p>
          <p className="mt-1 text-xs text-amber-200/70">
            Prioritize in upcoming meals
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-rose-300">
            <span>Expired Items</span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-rose-400">
            {stats.expired}
          </p>
          <p className="mt-1 text-xs text-rose-200/70">
            Review and log waste to track trends
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
            <span>Pantry Efficiency</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-400">
            {analytics.efficiency !== null ? `${analytics.efficiency}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-emerald-200/70">
            {analytics.consumed + analytics.wasted > 0
              ? `${analytics.consumed} consumed • ₹${Math.round(analytics.savedValue)} utilized`
              : 'Log consumed items to calculate'}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Urgent Expiry Alerts */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-semibold text-white">
                Urgent Expiry Alerts
              </h2>
            </div>
            <Link
              to="/inventory"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Manage all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Checking expiry schedules...
            </p>
          ) : urgentAlerts.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-white">
                All caught up — no urgent expiry alerts
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Every item in your pantry is currently fresh or your stock is clear.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {urgentAlerts.map((item) => {
                const status = resolveStatus(item);
                const days = getDaysRemaining(item.expiryDate);
                const isExpired = status === 'expired';

                return (
                  <div
                    key={item._id}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {item.category} • {item.quantity} {item.unit}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        isExpired
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      {days < 0
                        ? `Expired ${Math.abs(days)}d ago`
                        : days === 0
                          ? 'Expires today'
                          : `${days}d left`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Category Breakdown & Next Actions */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Layers className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">
                Stock by Category
              </h2>
            </div>

            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Add pantry items to view your category distribution.
              </p>
            ) : (
              <div className="space-y-3.5">
                {categoryBreakdown.map(([category, count]) => {
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">
                          {category}
                        </span>
                        <span className="text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-900/40 p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400">
              <Sparkles className="h-5 w-5" />
              <h2 className="text-base font-semibold text-white">
                Insights & Forecasting
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Review your monthly consumption vs. waste ratios or prepare for
              AI-driven restocking forecasts.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <Link
                to="/analytics"
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
              >
                <span>Open Waste Analytics</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/predictions"
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
              >
                <span>View ML Restocking Predictions</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Modal */}
      {modalOpen && (
        <ItemModal
          submitting={submitting}
          onClose={() => setModalOpen(false)}
          onSubmit={handleQuickAdd}
        />
      )}
    </div>
  );
}
