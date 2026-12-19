import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  Package,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Pencil,
  Trash2,
  Utensils,
  Ban,
  RefreshCw,
} from 'lucide-react';
import api from '../api/axios';
import ItemModal from '../components/ItemModal';

const STATUS_META = {
  fresh: {
    label: 'Fresh',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  expired: {
    label: 'Expired',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

const getDaysRemaining = (expiryDate) => {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
};

const resolveStatus = (item) => {
  if (item.status && STATUS_META[item.status]) return item.status;
  const days = getDaysRemaining(item.expiryDate);
  if (days === null) return 'fresh';
  if (days < 0) return 'expired';
  if (days <= 3) return 'expiring_soon';
  return 'fresh';
};

const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/inventory');
      const list = Array.isArray(res.data)
        ? res.data
        : res.data.items || res.data.data || [];
      setItems(list);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load pantry inventory.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const handleSaveItem = async (payload) => {
    setSubmitting(true);
    try {
      if (editingItem) {
        await api.put(`/inventory/${editingItem._id}`, payload);
        showNotice(`Updated "${payload.name}".`);
      } else {
        await api.post('/inventory', payload);
        showNotice(`Added "${payload.name}" to your pantry.`);
      }
      setModalOpen(false);
      setEditingItem(null);
      await fetchInventory();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    setError('');
    try {
      await api.delete(`/inventory/${item._id}`);
      setItems((prev) => prev.filter((i) => i._id !== item._id));
      showNotice(`Removed "${item.name}".`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete item.');
    }
  };

  const handleLogOutcome = async (item, outcome) => {
    setError('');
    const logPayload = {
      itemId: item._id,
      itemName: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      status: outcome,
      estimatedValue: Number(item.price) || 0,
    };

    try {
      try {
        await api.post('/analytics/log', logPayload);
      } catch (err) {
        if (err.response?.status === 404) {
          await api.post('/analytics', logPayload);
        } else {
          throw err;
        }
      }

      // Remove item from active pantry if the analytics endpoint didn't auto-remove it
      try {
        await api.delete(`/inventory/${item._id}`);
      } catch {
        // Already removed on the backend
      }

      setItems((prev) => prev.filter((i) => i._id !== item._id));
      showNotice(
        `Logged "${item.name}" as ${outcome === 'consumed' ? 'consumed' : 'wasted'}.`
      );
    } catch (err) {
      setError(
        err.response?.data?.message || `Failed to log item as ${outcome}.`
      );
    }
  };

  const categories = useMemo(() => {
    const unique = new Set(items.map((item) => item.category).filter(Boolean));
    return ['all', ...Array.from(unique).sort()];
  }, [items]);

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

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const status = resolveStatus(item);
      const matchesSearch =
        !query ||
        item.name?.toLowerCase().includes(query) ||
        item.category?.toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      const matchesCategory =
        categoryFilter === 'all' || item.category === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [items, search, statusFilter, categoryFilter]);

  const openAddModal = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Pantry Inventory
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track household groceries, monitor expiry windows, and log daily usage
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchInventory}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Total Items</span>
            <Package className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{stats.total}</p>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-emerald-300 text-xs font-medium">
            <span>Fresh</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400">{stats.fresh}</p>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-amber-300 text-xs font-medium">
            <span>Expiring Soon</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-400">
            {stats.expiring_soon}
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-rose-300 text-xs font-medium">
            <span>Expired</span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-400">{stats.expired}</p>
        </div>
      </div>

      {/* Feedback Banners */}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item or category..."
            className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: 'All' },
            { key: 'fresh', label: 'Fresh' },
            { key: 'expiring_soon', label: 'Expiring Soon' },
            { key: 'expired', label: 'Expired' },
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === key
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Loading your pantry inventory...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Package className="h-10 w-10 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-300">
              {items.length === 0
                ? 'Your pantry is empty'
                : 'No items match your current filters'}
            </p>
            <p className="text-xs text-slate-500">
              {items.length === 0
                ? 'Add your first grocery item to start tracking freshness and expiry alerts.'
                : 'Try clearing your search term or switching the status filter.'}
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add First Item
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Item</th>
                  <th className="px-5 py-3.5">Quantity</th>
                  <th className="px-5 py-3.5">Expiry</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredItems.map((item) => {
                  const status = resolveStatus(item);
                  const meta = STATUS_META[status];
                  const days = getDaysRemaining(item.expiryDate);

                  return (
                    <tr
                      key={item._id}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-white">{item.name}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                          <span>{item.category || 'Uncategorized'}</span>
                          {item.price !== undefined && item.price !== null && (
                            <>
                              <span className="text-slate-600">•</span>
                              <span>₹{Number(item.price).toFixed(0)}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-200 whitespace-nowrap">
                        {item.quantity} {item.unit}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="text-slate-200">
                          {formatDate(item.expiryDate)}
                        </p>
                        {days !== null && (
                          <p className="text-xs text-slate-400">
                            {days < 0
                              ? `${Math.abs(days)}d overdue`
                              : days === 0
                                ? 'Expires today'
                                : `${days}d left`}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Mark as Consumed"
                            onClick={() => handleLogOutcome(item, 'consumed')}
                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                          >
                            <Utensils className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Mark as Wasted"
                            onClick={() => handleLogOutcome(item, 'wasted')}
                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-1.5 text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                          >
                            <Ban className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Edit Item"
                            onClick={() => openEditModal(item)}
                            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Delete Item"
                            onClick={() => handleDelete(item)}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <ItemModal
          initialData={editingItem}
          submitting={submitting}
          onClose={() => {
            setModalOpen(false);
            setEditingItem(null);
          }}
          onSubmit={handleSaveItem}
        />
      )}
    </div>
  );
}
