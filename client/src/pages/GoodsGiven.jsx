import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, Eye, Trash2 } from 'lucide-react';
import {
  transactionService,
  shopkeeperService,
  purchaseService,
} from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { TransactionStatusBadge } from '@/components/BalanceBadge';
import { formatINR, toPaise, paiseToInputString } from '@/utils/currency';
import { formatDate, toInputDate } from '@/utils/date';

const UNITS = ['pieces', 'meters', 'sets', 'dozens', 'boxes', 'kg'];

const emptyLineItem = () => ({
  clothPurchaseId: '',
  clothName: '',
  category: 'General',
  quantity: '1',
  unit: 'pieces',
  pricePerUnit: '',
});

const initialForm = () => ({
  shopkeeperId: '',
  goodsGivenDate: toInputDate(new Date()),
  dueDate: '',
  initialPayment: '0',
  paymentMethod: 'Cash',
  referenceNumber: '',
  applyAvailableAdvance: true,
  notes: '',
  items: [emptyLineItem()],
});

export default function GoodsGiven() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [shopkeepers, setShopkeepers] = useState([]);
  const [purchases, setPurchases] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const [skRes, purRes] = await Promise.all([
        shopkeeperService.list({ limit: 100 }),
        purchaseService.list({ limit: 100 }),
      ]);
      setShopkeepers(skRes.data || []);
      setPurchases(purRes.data || []);
    } catch {
      // Lookups failure handled when modal opens
    }
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingId(null);
      setForm(initialForm());
      setFormError('');
      setModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await transactionService.list({
        page,
        limit: 15,
        search: debouncedSearch,
        status: statusFilter,
        startDate,
        endDate,
      });
      setTransactions(res.data || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load transactions'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, startDate, endDate]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const openCreate = () => {
    loadLookups();
    setEditingId(null);
    setForm(initialForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = async (txnId) => {
    loadLookups();
    setFormError('');
    try {
      const detail = await transactionService.getById(txnId);
      setEditingId(detail._id);
      setForm({
        shopkeeperId: detail.shopkeeperId?._id || detail.shopkeeperId || '',
        goodsGivenDate: toInputDate(detail.goodsGivenDate),
        dueDate: detail.dueDate ? toInputDate(detail.dueDate) : '',
        initialPayment: paiseToInputString(detail.initialPaymentPaise),
        paymentMethod: 'Cash',
        referenceNumber: '',
        applyAvailableAdvance: true,
        notes: detail.notes || '',
        items: (detail.items || []).map((it) => ({
          clothPurchaseId: it.clothPurchaseId || '',
          clothName: it.clothName,
          category: it.category || 'General',
          quantity: String(it.quantity),
          unit: it.unit || 'pieces',
          pricePerUnit: paiseToInputString(it.pricePerUnitPaise),
        })),
      });
      setModalOpen(true);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load transaction for editing'));
    }
  };

  const openDetails = async (txnId) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const data = await transactionService.getById(txnId);
      setDetailData(data);
    } catch (err) {
      setDetailData({ error: extractErrorMessage(err, 'Failed to load details') });
    } finally {
      setDetailLoading(false);
    }
  };

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const selectClothRecord = (idx, purchaseId) => {
    if (!purchaseId) {
      updateItem(idx, { clothPurchaseId: '' });
      return;
    }
    const found = purchases.find((p) => p._id === purchaseId);
    if (found) {
      updateItem(idx, {
        clothPurchaseId: found._id,
        clothName: found.clothName,
        category: found.category || 'General',
        unit: found.unit || 'pieces',
        pricePerUnit: paiseToInputString(found.pricePerUnitPaise),
      });
    }
  };

  const addItemRow = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, emptyLineItem()] }));
  };

  const removeItemRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((_, i) => i !== idx) : prev.items,
    }));
  };

  const selectedShopkeeper = shopkeepers.find((s) => s._id === form.shopkeeperId);

  const itemsTotalPaise = form.items.reduce((sum, it) => {
    const qty = Number(it.quantity);
    const price = toPaise(it.pricePerUnit);
    if (!Number.isFinite(qty) || qty <= 0 || price < 0) return sum;
    return sum + Math.round(qty * price);
  }, 0);

  const initialPayPaise = editingId ? 0 : toPaise(form.initialPayment);
  const availableAdvancePaise =
    !editingId && form.applyAvailableAdvance && selectedShopkeeper
      ? selectedShopkeeper.advanceCreditPaise || 0
      : 0;
  const advanceUsedPaise = Math.min(availableAdvancePaise, itemsTotalPaise);
  const projectedBalancePaise = Math.max(0, itemsTotalPaise - advanceUsedPaise - initialPayPaise);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');

    try {
      const normalizedItems = form.items.map((it) => ({
        clothPurchaseId: it.clothPurchaseId || null,
        clothName: it.clothName.trim(),
        category: it.category.trim() || 'General',
        quantity: Number(it.quantity),
        unit: it.unit,
        pricePerUnitPaise: toPaise(it.pricePerUnit),
      }));

      if (editingId) {
        await transactionService.update(editingId, {
          items: normalizedItems,
          goodsGivenDate: form.goodsGivenDate,
          dueDate: form.dueDate || null,
          notes: form.notes,
        });
      } else {
        await transactionService.create({
          shopkeeperId: form.shopkeeperId,
          items: normalizedItems,
          goodsGivenDate: form.goodsGivenDate,
          dueDate: form.dueDate || null,
          initialPaymentPaise: toPaise(form.initialPayment),
          paymentMethod: form.paymentMethod,
          referenceNumber: form.referenceNumber,
          applyAvailableAdvance: form.applyAvailableAdvance,
          notes: form.notes,
        });
      }

      setModalOpen(false);
      loadTransactions();
      loadLookups();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save transaction'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (txn) => {
    const ok = window.confirm(
      `Delete transaction ${txn.transactionCode} (${formatINR(txn.totalAmountPaise)})?\n\nThis will recalculate the shopkeeper's ledger and outstanding balance.`
    );
    if (!ok) return;
    setError('');
    try {
      await transactionService.remove(txn._id);
      loadTransactions();
      loadLookups();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete transaction'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Goods Given to Shopkeepers</h1>
          <p className="text-sm text-slate-600">
            Supply one or multiple clothing items to shopkeepers and track exact transaction balances.
          </p>
        </div>
        <Button onClick={openCreate} size="lg">
          <Plus className="h-4 w-4" />
          Add Transaction
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search transaction code, shopkeeper, or cloth..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Unpaid</option>
            <option value="partial">Partially Paid</option>
            <option value="settled">Settled</option>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Date &amp; Code</th>
                <th className="px-4 py-3">Shopkeeper</th>
                <th className="px-4 py-3">Clothes Supplied</th>
                <th className="px-4 py-3 text-right">Total Bill</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3">Status / Balance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No goods given transactions yet. Click &ldquo;+ Add Transaction&rdquo; to begin.
                  </td>
                </tr>
              ) : (
                transactions.map((txn) => (
                  <tr key={txn._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{formatDate(txn.goodsGivenDate)}</p>
                      <p className="text-xs text-slate-500">{txn.transactionCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{txn.shopkeeperId?.name || '—'}</p>
                      <p className="text-xs text-slate-500">{txn.shopkeeperId?.shopName}</p>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-slate-800 truncate">{txn.itemsSummary}</p>
                      <p className="text-xs text-slate-500">{txn.itemsCount} item(s)</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatINR(txn.totalAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatINR(txn.paidAmountPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <TransactionStatusBadge
                        status={txn.status}
                        outstandingBalancePaise={txn.outstandingBalancePaise}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openDetails(txn._id)} title="View details">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(txn._id)} title="Edit">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(txn)} title="Delete">
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onPageChange={setPage} />
      </Card>

      {/* Add / Edit Transaction Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Goods Given Transaction' : 'Add Goods Given Transaction'}
        subtitle="Add multiple clothing items from stock or enter them manually."
        maxWidth="max-w-4xl"
      >
        {formError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <Label required>Shopkeeper</Label>
              <Select
                required
                disabled={Boolean(editingId)}
                value={form.shopkeeperId}
                onChange={(e) => setForm({ ...form, shopkeeperId: e.target.value })}
              >
                <option value="">Select shopkeeper...</option>
                {shopkeepers.map((sk) => (
                  <option key={sk._id} value={sk._id}>
                    {sk.name} — {sk.shopName}
                  </option>
                ))}
              </Select>
              {selectedShopkeeper && (
                <p className="mt-1 text-xs">
                  {selectedShopkeeper.advanceCreditPaise > 0 ? (
                    <span className="text-emerald-700 font-semibold">
                      Available Advance Credit: {formatINR(selectedShopkeeper.advanceCreditPaise)}
                    </span>
                  ) : selectedShopkeeper.outstandingDebtPaise > 0 ? (
                    <span className="text-red-700 font-semibold">
                      Current Debt: {formatINR(selectedShopkeeper.outstandingDebtPaise)}
                    </span>
                  ) : (
                    <span className="text-slate-500">Account Settled</span>
                  )}
                </p>
              )}
            </div>

            <div>
              <Label required>Goods Given Date</Label>
              <Input
                type="date"
                required
                value={form.goodsGivenDate}
                onChange={(e) => setForm({ ...form, goodsGivenDate: e.target.value })}
              />
            </div>

            <div>
              <Label>Due Date (Optional)</Label>
              <Input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="mb-0" required>
                Clothes Supplied ({form.items.length})
              </Label>
              <Button variant="outline" size="sm" onClick={addItemRow}>
                <Plus className="h-3.5 w-3.5" />
                Add Another Item
              </Button>
            </div>

            <div className="space-y-3">
              {form.items.map((item, idx) => {
                const linePaise = Math.round(
                  (Number(item.quantity) || 0) * toPaise(item.pricePerUnit)
                );
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-4">
                        <Label>Pick From Purchased Cloth (Optional)</Label>
                        <Select
                          value={item.clothPurchaseId}
                          onChange={(e) => selectClothRecord(idx, e.target.value)}
                        >
                          <option value="">-- Enter Manually --</option>
                          {purchases.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.clothName} ({p.purchaseLocation}) — {formatINR(p.pricePerUnitPaise)}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="sm:col-span-4">
                        <Label required>Cloth Name</Label>
                        <Input
                          required
                          value={item.clothName}
                          onChange={(e) => updateItem(idx, { clothName: e.target.value })}
                          placeholder="e.g., Cotton Shirts"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <Label>Category</Label>
                        <Input
                          value={item.category}
                          onChange={(e) => updateItem(idx, { category: e.target.value })}
                          placeholder="Shirts"
                        />
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={form.items.length === 1}
                          onClick={() => removeItemRow(idx)}
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                      <div>
                        <Label required>Quantity</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label required>Unit</Label>
                        <Select
                          value={item.unit}
                          onChange={(e) => updateItem(idx, { unit: e.target.value })}
                        >
                          {UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <Label required>Price / Unit (₹)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={item.pricePerUnit}
                          onChange={(e) => updateItem(idx, { pricePerUnit: e.target.value })}
                          placeholder="200"
                        />
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-right">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Line Total</p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatINR(linePaise)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Initial Payment (on Create) */}
          {!editingId && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-slate-200 p-4">
              <div>
                <Label>Initial Payment Received (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.initialPayment}
                  onChange={(e) => setForm({ ...form, initialPayment: e.target.value })}
                />
              </div>
              <div>
                <Label>Payment Method</Label>
                <Select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Other">Other</option>
                </Select>
              </div>
              <div>
                <Label>Reference Number</Label>
                <Input
                  value={form.referenceNumber}
                  onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                  placeholder="Optional UPI / txn ref"
                />
              </div>

              {selectedShopkeeper?.advanceCreditPaise > 0 && (
                <label className="sm:col-span-3 flex items-center gap-2 text-sm text-emerald-800 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.applyAvailableAdvance}
                    onChange={(e) =>
                      setForm({ ...form, applyAvailableAdvance: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Automatically adjust available Advance Credit (
                  {formatINR(selectedShopkeeper.advanceCreditPaise)}) against this bill
                </label>
              )}
            </div>
          )}

          {/* Totals Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-900 text-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-slate-300 uppercase">Total Bill Amount</p>
              <p className="text-xl font-bold tabular-nums">{formatINR(itemsTotalPaise)}</p>
            </div>
            {!editingId && (
              <div>
                <p className="text-xs text-slate-300 uppercase">Advance + Initial Paid</p>
                <p className="text-xl font-bold text-emerald-400 tabular-nums">
                  {formatINR(advanceUsedPaise + initialPayPaise)}
                </p>
              </div>
            )}
            {!editingId && (
              <div>
                <p className="text-xs text-slate-300 uppercase">Outstanding Balance</p>
                <p className="text-xl font-bold text-red-400 tabular-nums">
                  {formatINR(projectedBalancePaise)}
                </p>
              </div>
            )}
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Transport, parcel count, or special notes..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Transaction' : 'Save Transaction'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transaction Details Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title="Transaction Details"
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Loading details...</div>
        ) : detailData?.error ? (
          <div className="text-sm text-red-600">{detailData.error}</div>
        ) : detailData ? (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4">
              <div>
                <p className="text-xs text-slate-500">{detailData.transactionCode}</p>
                <h3 className="text-lg font-bold text-slate-900">
                  {detailData.shopkeeperId?.name} ({detailData.shopkeeperId?.shopName})
                </h3>
                <p className="text-xs text-slate-600">
                  Given Date: {formatDate(detailData.goodsGivenDate)}
                  {detailData.dueDate ? ` · Due: ${formatDate(detailData.dueDate)}` : ''}
                </p>
              </div>
              <div className="text-right">
                <TransactionStatusBadge
                  status={detailData.status}
                  outstandingBalancePaise={detailData.outstandingBalancePaise}
                />
                <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {formatINR(detailData.totalAmountPaise)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-left">Cloth</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Price</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailData.items || []).map((it) => (
                    <tr key={it._id}>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {it.clothName}{' '}
                        <span className="text-xs text-slate-500">({it.category})</span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatINR(it.pricePerUnitPaise)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatINR(it.totalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailData.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded p-3 border border-slate-200">
                <strong>Notes:</strong> {detailData.notes}
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
