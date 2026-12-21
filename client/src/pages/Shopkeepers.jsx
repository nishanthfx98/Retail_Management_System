import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Eye, BookOpen, Phone, MapPin, Trash2 } from 'lucide-react';
import { shopkeeperService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { BalanceBadge, TransactionStatusBadge } from '@/components/BalanceBadge';
import { formatINR } from '@/utils/currency';
import { formatDate } from '@/utils/date';

const emptyForm = {
  name: '',
  shopName: '',
  phone: '',
  address: '',
  notes: '',
};

export default function Shopkeepers() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('all');
  const debouncedSearch = useDebounce(search, 250);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadShopkeepers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await shopkeeperService.list({
        page,
        limit: 15,
        search: debouncedSearch,
        balanceFilter,
      });
      setItems(res.data || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load shopkeepers'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, balanceFilter]);

  useEffect(() => {
    loadShopkeepers();
  }, [loadShopkeepers]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (sk) => {
    setEditingId(sk._id);
    setForm({
      name: sk.name || '',
      shopName: sk.shopName || '',
      phone: sk.phone || '',
      address: sk.address || '',
      notes: sk.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editingId) {
        await shopkeeperService.update(editingId, form);
      } else {
        await shopkeeperService.create(form);
      }
      setModalOpen(false);
      loadShopkeepers();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save shopkeeper'));
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (id) => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const data = await shopkeeperService.getById(id);
      setHistoryData(data);
    } catch (err) {
      setHistoryData({ error: extractErrorMessage(err, 'Failed to load history') });
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDelete = async (sk) => {
    const ok = window.confirm(`Delete shopkeeper "${sk.name}" (${sk.shopName})?`);
    if (!ok) return;
    setError('');
    try {
      await shopkeeperService.remove(sk._id);
      loadShopkeepers();
    } catch (err) {
      if (err?.response?.status === 409) {
        const forceOk = window.confirm(
          `${extractErrorMessage(err)}\n\nDo you want to permanently delete this shopkeeper along with ALL their transactions, payments, and ledger entries?`
        );
        if (!forceOk) return;
        try {
          await shopkeeperService.remove(sk._id, { force: true });
          loadShopkeepers();
        } catch (forceErr) {
          setError(extractErrorMessage(forceErr, 'Failed to delete shopkeeper'));
        }
      } else {
        setError(extractErrorMessage(err, 'Failed to delete shopkeeper'));
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shopkeepers</h1>
          <p className="text-sm text-slate-600">
            Manage retail shopkeepers, contact details, supplied totals, debts, and advance credits.
          </p>
        </div>
        <Button onClick={openCreate} size="lg">
          <Plus className="h-4 w-4" />
          Add Shopkeeper
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search by shopkeeper name, shop name, phone, or address..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={balanceFilter}
            onChange={(e) => {
              setBalanceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Balances</option>
            <option value="debt">With Outstanding Debt (Red)</option>
            <option value="credit">With Advance Credit (Green)</option>
            <option value="settled">Settled Accounts</option>
          </Select>
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Shopkeeper &amp; Shop</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3 text-right">Goods Supplied</th>
                <th className="px-4 py-3 text-right">Amount Received</th>
                <th className="px-4 py-3">Balance Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading shopkeepers...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No shopkeepers found. Click &ldquo;Add Shopkeeper&rdquo; to create your first customer.
                  </td>
                </tr>
              ) : (
                items.map((sk) => (
                  <tr key={sk._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{sk.name}</p>
                      <p className="text-xs text-slate-500">{sk.shopName}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        <span>{sk.phone}</span>
                      </div>
                      {sk.address && (
                        <div className="flex items-center gap-1.5 mt-0.5 text-slate-500">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[200px]">{sk.address}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(sk.totalSuppliedPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatINR(sk.totalReceivedPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <BalanceBadge
                        debtPaise={sk.outstandingDebtPaise}
                        creditPaise={sk.advanceCreditPaise}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => openHistory(sk._id)}>
                          <Eye className="h-3.5 w-3.5" />
                          History
                        </Button>
                        <Link to={`/ledger?shopkeeperId=${sk._id}`}>
                          <Button variant="outline" size="sm">
                            <BookOpen className="h-3.5 w-3.5" />
                            Ledger
                          </Button>
                        </Link>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(sk)} title="Edit">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(sk)}
                          title="Delete shopkeeper"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onPageChange={setPage} />
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Shopkeeper' : 'Add New Shopkeeper'}
      >
        {formError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label required>Shopkeeper Name</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Suresh Kumar"
              />
            </div>
            <div>
              <Label required>Shop Name</Label>
              <Input
                required
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                placeholder="e.g., Suresh Fashion Point"
              />
            </div>
          </div>

          <div>
            <Label required>Phone Number</Label>
            <Input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g., 9876543210"
            />
          </div>

          <div>
            <Label>Address</Label>
            <Textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Shop address, market, city"
            />
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Payment terms, credit limit notes, etc."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Shopkeeper' : 'Save Shopkeeper'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Complete Customer History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Shopkeeper History &amp; Profile"
        maxWidth="max-w-3xl"
      >
        {historyLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Loading customer history...</div>
        ) : historyData?.error ? (
          <div className="text-sm text-red-600">{historyData.error}</div>
        ) : historyData?.shopkeeper ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{historyData.shopkeeper.name}</h3>
                <p className="text-sm text-slate-600">{historyData.shopkeeper.shopName}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {historyData.shopkeeper.phone}
                  {historyData.shopkeeper.address ? ` · ${historyData.shopkeeper.address}` : ''}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <BalanceBadge
                  debtPaise={historyData.shopkeeper.outstandingDebtPaise}
                  creditPaise={historyData.shopkeeper.advanceCreditPaise}
                />
                <Link to={`/ledger?shopkeeperId=${historyData.shopkeeper._id}`}>
                  <Button size="sm" variant="outline">
                    <BookOpen className="h-3.5 w-3.5" />
                    Open Full Ledger
                  </Button>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Supplied</p>
                <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
                  {formatINR(historyData.shopkeeper.totalSuppliedPaise)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Received</p>
                <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
                  {formatINR(historyData.shopkeeper.totalReceivedPaise)}
                </p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-xs text-red-700">Outstanding Debt</p>
                <p className="text-base font-bold text-red-700 tabular-nums mt-1">
                  {formatINR(historyData.shopkeeper.outstandingDebtPaise)}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700">Advance Credit</p>
                <p className="text-base font-bold text-emerald-700 tabular-nums mt-1">
                  {formatINR(historyData.shopkeeper.advanceCreditPaise)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Recent Goods Supplied ({historyData.transactions.length})
              </h4>
              {historyData.transactions.length === 0 ? (
                <p className="text-sm text-slate-500">No goods supplied yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {historyData.transactions.map((t) => (
                    <div key={t._id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {t.transactionCode} · {formatDate(t.goodsGivenDate)}
                        </p>
                        <p className="text-slate-500">{t.itemsSummary}</p>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="font-bold text-slate-900 tabular-nums">
                          {formatINR(t.totalAmountPaise)}
                        </p>
                        <TransactionStatusBadge
                          status={t.status}
                          outstandingBalancePaise={t.outstandingBalancePaise}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Recent Payments ({historyData.payments.length})
              </h4>
              {historyData.payments.length === 0 ? (
                <p className="text-sm text-slate-500">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {historyData.payments.map((p) => (
                    <div key={p._id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {p.paymentCode} · {formatDate(p.paymentDate)} ({p.paymentMethod})
                        </p>
                        {p.referenceNumber && <p className="text-slate-500">Ref: {p.referenceNumber}</p>}
                      </div>
                      <p className="font-bold text-emerald-700 tabular-nums">
                        +{formatINR(p.amountPaise)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
