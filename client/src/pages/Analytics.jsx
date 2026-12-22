import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  TrendingUp,
  CheckCircle2,
  Ban,
  IndianRupee,
  RefreshCw,
  ArrowRight,
  Layers,
  History,
  Utensils,
} from 'lucide-react';
import api from '../api/axios';

const formatINR = (amount) =>
  `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const normalizeAnalyticsResponse = (summaryRes, logsRes) => {
  const logsRaw = logsRes?.data;
  const logs = Array.isArray(logsRaw)
    ? logsRaw
    : Array.isArray(logsRaw?.logs)
      ? logsRaw.logs
      : Array.isArray(logsRaw?.data)
        ? logsRaw.data
        : [];

  const summaryRaw = summaryRes?.data;
  const summary = summaryRaw?.summary || summaryRaw || {};

  if (logs.length > 0) {
    const consumedLogs = logs.filter((l) => l.status === 'consumed');
    const wastedLogs = logs.filter((l) => l.status === 'wasted');
    const total = consumedLogs.length + wastedLogs.length;

    const consumedValue = consumedLogs.reduce(
      (sum, l) => sum + (Number(l.estimatedValue ?? l.value ?? l.price) || 0),
      0
    );
    const wastedValue = wastedLogs.reduce(
      (sum, l) => sum + (Number(l.estimatedValue ?? l.value ?? l.price) || 0),
      0
    );

    const categoryMap = logs.reduce((acc, log) => {
      const cat = log.category || 'Other';
      if (!acc[cat]) {
        acc[cat] = {
          category: cat,
          consumed: 0,
          wasted: 0,
          consumedValue: 0,
          wastedValue: 0,
        };
      }
      const val = Number(log.estimatedValue ?? log.value ?? log.price) || 0;
      if (log.status === 'consumed') {
        acc[cat].consumed += 1;
        acc[cat].consumedValue += val;
      } else if (log.status === 'wasted') {
        acc[cat].wasted += 1;
        acc[cat].wastedValue += val;
      }
      return acc;
    }, {});

    const categories = Object.values(categoryMap).sort(
      (a, b) => b.consumed + b.wasted - (a.consumed + a.wasted)
    );

    const sortedLogs = [...logs].sort(
      (a, b) =>
        new Date(b.loggedAt || b.date || b.createdAt || 0) -
        new Date(a.loggedAt || a.date || a.createdAt || 0)
    );

    return {
      consumed: consumedLogs.length,
      wasted: wastedLogs.length,
      total,
      efficiency:
        total > 0 ? Math.round((consumedLogs.length / total) * 100) : null,
      consumedValue,
      wastedValue,
      categories,
      logs: sortedLogs,
    };
  }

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
  const consumedValue = Number(
    summary.estimatedSavings ?? summary.moneySaved ?? summary.consumedValue ?? 0
  );
  const wastedValue = Number(
    summary.wastedValue ?? summary.moneyWasted ?? summary.estimatedLoss ?? 0
  );

  const rawCategories = summary.categoryBreakdown || summary.byCategory || [];
  const categories = Array.isArray(rawCategories)
    ? rawCategories.map((c) => ({
        category: c.category || c._id || 'Other',
        consumed: Number(c.consumed ?? c.consumedCount ?? 0),
        wasted: Number(c.wasted ?? c.wastedCount ?? 0),
        consumedValue: Number(c.consumedValue ?? c.saved ?? 0),
        wastedValue: Number(c.wastedValue ?? c.lost ?? 0),
      }))
    : [];

  return {
    consumed,
    wasted,
    total,
    efficiency,
    consumedValue,
    wastedValue,
    categories,
    logs: [],
  };
};

export default function Analytics() {
  const [data, setData] = useState({
    consumed: 0,
    wasted: 0,
    total: 0,
    efficiency: null,
    consumedValue: 0,
    wastedValue: 0,
    categories: [],
    logs: [],
  });
  const [logFilter, setLogFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let logsRes = null;
      let summaryRes = null;

      try {
        logsRes = await api.get('/analytics');
      } catch (err) {
        if (err.response?.status !== 404) {
          throw err;
        }
      }

      try {
        summaryRes = await api.get('/analytics/summary');
      } catch (err) {
        if (!logsRes && err.response?.status !== 404) {
          throw err;
        }
      }

      if (!summaryRes && logsRes?.data && !Array.isArray(logsRes.data)) {
        summaryRes = logsRes;
      }

      setData(normalizeAnalyticsResponse(summaryRes, logsRes));
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load consumption analytics.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return data.logs;
    return data.logs.filter((log) => log.status === logFilter);
  }, [data.logs, logFilter]);

  const consumedPct =
    data.total > 0 ? Math.round((data.consumed / data.total) * 100) : 0;
  const wastedPct = data.total > 0 ? 100 - consumedPct : 0;

  // SVG Donut ring metrics
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const consumedStroke = (consumedPct / 100) * circumference;
  const wastedStroke = (wastedPct / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Consumption & Waste Analytics
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor pantry efficiency, grocery utilization, and household savings
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAnalytics}
          className="self-start sm:self-auto flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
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
            <span>Total Logged Items</span>
            <BarChart3 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{data.total}</p>
          <p className="mt-1 text-xs text-slate-400">
            {data.consumed} consumed • {data.wasted} wasted
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
            <span>Efficiency Rate</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-400">
            {data.efficiency !== null ? `${data.efficiency}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-emerald-200/70">
            Share of logged items consumed
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
            <span>Value Utilized</span>
            <IndianRupee className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">
            {formatINR(data.consumedValue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Saved through timely consumption
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-rose-300">
            <span>Value Wasted</span>
            <Ban className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-rose-400">
            {formatINR(data.wastedValue)}
          </p>
          <p className="mt-1 text-xs text-rose-200/70">
            Estimated loss from wasted stock
          </p>
        </div>
      </div>

      {/* Empty State vs Charts */}
      {!loading && data.total === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center space-y-3">
          <Utensils className="h-10 w-10 text-slate-600 mx-auto" />
          <p className="text-base font-medium text-white">
            No consumption or waste logs yet
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Mark items as Consumed or Wasted from your Pantry Inventory to build
            efficiency charts and track savings in ₹.
          </p>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors"
          >
            Go to Inventory
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <>
          {/* Ratio Donut + Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Consumed vs Wasted Donut */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 flex flex-col justify-between">
              <div className="flex items-center gap-2 mb-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">
                  Consumed vs. Wasted
                </h2>
              </div>

              <div className="flex items-center justify-center my-2">
                <div className="relative h-40 w-40">
                  <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#1e293b"
                      strokeWidth="16"
                    />
                    {consumedPct > 0 && (
                      <circle
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="16"
                        strokeDasharray={`${consumedStroke} ${circumference}`}
                        strokeLinecap="butt"
                      />
                    )}
                    {wastedPct > 0 && (
                      <circle
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth="16"
                        strokeDasharray={`${wastedStroke} ${circumference}`}
                        strokeDashoffset={-consumedStroke}
                        strokeLinecap="butt"
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold text-white">
                      {data.efficiency ?? 0}%
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Efficiency
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 mt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Consumed
                  </span>
                  <span className="font-medium text-white">
                    {data.consumed} ({consumedPct}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Wasted
                  </span>
                  <span className="font-medium text-white">
                    {data.wasted} ({wastedPct}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <div className="flex items-center gap-2 mb-5">
                <Layers className="h-5 w-5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">
                  Efficiency by Category
                </h2>
              </div>

              {data.categories.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  Category breakdown will appear once individual usage logs are
                  returned by the API.
                </p>
              ) : (
                <div className="space-y-4">
                  {data.categories.map((cat) => {
                    const catTotal = cat.consumed + cat.wasted;
                    const cPct =
                      catTotal > 0 ? (cat.consumed / catTotal) * 100 : 0;
                    const wPct = catTotal > 0 ? 100 - cPct : 0;

                    return (
                      <div key={cat.category} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-200">
                            {cat.category}
                          </span>
                          <span className="text-slate-400">
                            <span className="text-emerald-400">
                              {cat.consumed} consumed
                            </span>
                            {' • '}
                            <span className="text-rose-400">
                              {cat.wasted} wasted
                            </span>
                            {(cat.consumedValue > 0 || cat.wastedValue > 0) && (
                              <>
                                {' • '}
                                {formatINR(cat.consumedValue)} saved
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                          {cPct > 0 && (
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${cPct}%` }}
                            />
                          )}
                          {wPct > 0 && (
                            <div
                              className="h-full bg-rose-500"
                              style={{ width: `${wPct}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent Logs Table */}
          {data.logs.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 px-6 py-4">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-emerald-400" />
                  <h2 className="text-base font-semibold text-white">
                    Recent Usage Log
                  </h2>
                </div>

                <div className="flex items-center gap-1.5">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'consumed', label: 'Consumed' },
                    { key: 'wasted', label: 'Wasted' },
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLogFilter(key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                        logFilter === key
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 bg-slate-950/70 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-6 py-3">Item</th>
                      <th className="px-6 py-3">Quantity</th>
                      <th className="px-6 py-3">Value</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Logged Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-6 py-8 text-center text-xs text-slate-400"
                        >
                          No {logFilter} records found.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log, idx) => {
                        const isConsumed = log.status === 'consumed';
                        return (
                          <tr
                            key={log._id || `${log.itemName}-${idx}`}
                            className="hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="px-6 py-3.5">
                              <p className="font-medium text-white">
                                {log.itemName || log.name || 'Unnamed item'}
                              </p>
                              <p className="text-xs text-slate-400">
                                {log.category || 'Uncategorized'}
                              </p>
                            </td>
                            <td className="px-6 py-3.5 text-slate-200 whitespace-nowrap">
                              {log.quantity ?? '—'} {log.unit || ''}
                            </td>
                            <td className="px-6 py-3.5 text-slate-200 whitespace-nowrap">
                              {formatINR(
                                log.estimatedValue ?? log.value ?? log.price ?? 0
                              )}
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                  isConsumed
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                }`}
                              >
                                {isConsumed ? 'Consumed' : 'Wasted'}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right text-xs text-slate-400 whitespace-nowrap">
                              {formatDate(
                                log.loggedAt || log.date || log.createdAt
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
