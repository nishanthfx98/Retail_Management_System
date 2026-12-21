import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  paymentService,
  shopkeeperService,
  transactionService,
} from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { Badge } from '@/components/ui/Badge';
import { formatINR, toPaise } from '@/utils/currency';
import { formatDate, toInputDate } from '@/utils/date';

const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

const initialForm = (shopkeeperId = '') => ({
  shopkeeperId,
  amount: '',
  paymentDate: toInputDate(new Date()),
  paymentMethod: 'Cash',
  referenceNumber: '',
  allocationMode: 'auto', // 'auto' | 'manual' | 'advance'
  relatedTransactionId: '',
  manualAllocations: {}, // { [txnId]: rupeeString }
  notes: '',
});

export default function Payments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [shopkeepers, setShopkeepers] = useState([]);
  const [openTransactions, setOpenTransactions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(() => initialForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadShopkeepers = useCallback(async () => {
    try {
      const res = await shopkeeperService.list({ limit: 100 });
      setShopkeepers(res.data || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadShopkeepers();
  }, [loadShopkeepers]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const preSk = searchParams.get('shopkeeperId') || '';
      setForm(initialForm(preSk));
      setFormError('');
      setModalOpen(true);
      searchParams.delete('new');
      searchParams.delete('shopkeeperId');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await paymentService.list({
        page,
        limit: 15,
        search: debouncedSearch,
        paymentMethod: methodFilter,
        startDate,
        endDate,
      });
      setPayments(res.data || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load payments'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, methodFilter, startDate, endDate]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (!modalOpen || !form.shopkeeperId) {
      setOpenTransactions([]);
      return;
    }
    transactionService
      .list({ shopkeeperId: form.shopkeeperId, limit: 100 })
      .then((res) => {
        const unpaid = (res.data || []).filter((t) => t.outstandingBalancePaise > 0);
        setOpenTransactions(unpaid);
      })
      .catch(() => setOpenTransactions([]));
  }, [modalOpen, form.shopkeeperId]);

  const openModal = () => {
    loadShopkeepers();
    setForm(initialForm());
    setFormError('');
    setModalOpen(true);
  };

  const selectedShopkeeper = shopkeepers.find((s) => s._id === form.shopkeeperId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');

    const amountPaise = toPaise(form.amount);
    if (amountPaise <= 0) {
      setFormError('Payment amount must be greater than ₹0.');
      setSaving(false);
      return;
    }

    try {
      const payload = {
        shopkeeperId: form.shopkeeperId,
        amountPaise,
        paymentDate: form.paymentDate,
        paymentMethod: form.paymentMethod,
        referenceNumber: form.referenceNumber,
        notes: form.notes,
        allocationMode: form.allocationMode,
        relatedTransactionId:
          form.allocationMode === 'auto' && form.relatedTransactionId
            ? form.relatedTransactionId
            : null,
        allocations:
          form.allocationMode === 'manual'
            ? Object.entries(form.manualAllocations)
                .map(([transactionId, val]) => ({
                  transactionId,
                  amountPaise: toPaise(val),
                }))
                .filter((a) => a.amountPaise > 0)
            : [],
      };

      await paymentService.create(payload);
      setModalOpen(false);
      loadPayments();
      loadShopkeepers();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to record payment'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pay) => {
    const ok = window.confirm(
      `Delete payment ${pay.paymentCode} (${formatINR(pay.amountPaise)})?\n\nThis will reverse its allocations and recalculate the shopkeeper's ledger and balance.`
    );
    if (!ok) return;
    setError('');
    try {
      await paymentService.remove(pay._id);
      loadPayments();
      loadShopkeepers();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete payment'));
    }
  };

  const manualSumPaise = Object.values(form.manualAllocations).reduce(
    (s, v) => s + toPaise(v),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-600">
            Record partial, full, multi-bill, or advance payments. All payment records are preserved permanently.
          </p>
        </div>
        <Button variant="success" size="lg" onClick={openModal}>
          <Plus className="h-4 w-4" />
          Record Payment
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search payment code, shopkeeper, or reference number..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Payment Methods</option>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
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
                <th className="px-4 py-3">Payment Date</th>
                <th className="px-4 py-3">Code &amp; Method</th>
                <th className="px-4 py-3">Shopkeeper</th>
                <th className="px-4 py-3">Allocated Transactions / Advance</th>
                <th className="px-4 py-3 text-right">Amount Received</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading payment history...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No payment records yet. Click &ldquo;+ Record Payment&rdquo; to record a payment.
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
                  <tr key={pay._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-800 font-medium">
                      {formatDate(pay.paymentDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{pay.paymentCode}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge variant="outline">{pay.paymentMethod}</Badge>
                        {pay.referenceNumber && (
                          <span className="text-xs text-slate-500">Ref: {pay.referenceNumber}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{pay.shopkeeperId?.name || '—'}</p>
                      <p className="text-xs text-slate-500">{pay.shopkeeperId?.shopName}</p>
                    </td>
                    <td className="px-4 py-3 text-xs space-y-1">
                      {(pay.allocations || []).map((al, i) => (
                        <div key={i} className="text-slate-700">
                          {al.transactionCode}:{' '}
                          <strong className="tabular-nums">{formatINR(al.amountPaise)}</strong>
                        </div>
                      ))}
                      {pay.advanceAmountPaise > 0 && (
                        <Badge variant="credit">
                          Advance Credit: {formatINR(pay.advanceAmountPaise)}
                        </Badge>
                      )}
                      {pay.notes && <p className="text-slate-500">{pay.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700 text-base tabular-nums">
                      +{formatINR(pay.amountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(pay)}
                        title="Delete payment"
                      >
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

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Payment"
        subtitle="Supports partial payments, multi-transaction allocation, and advance payments."
        maxWidth="max-w-2xl"
      >
        {formError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label required>Shopkeeper</Label>
              <Select
                required
                value={form.shopkeeperId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    shopkeeperId: e.target.value,
                    relatedTransactionId: '',
                    manualAllocations: {},
                  })
                }
              >
                <option value="">Select shopkeeper...</option>
                {shopkeepers.map((sk) => (
                  <option key={sk._id} value={sk._id}>
                    {sk.name} — {sk.shopName}
                  </option>
                ))}
              </Select>
              {selectedShopkeeper && (
                <div className="mt-1.5 text-xs flex flex-wrap gap-2">
                  {selectedShopkeeper.outstandingDebtPaise > 0 && (
                    <span className="text-red-700 font-semibold">
                      Debt: {formatINR(selectedShopkeeper.outstandingDebtPaise)}
                    </span>
                  )}
                  {selectedShopkeeper.advanceCreditPaise > 0 && (
                    <span className="text-emerald-700 font-semibold">
                      Advance Credit: {formatINR(selectedShopkeeper.advanceCreditPaise)}
                    </span>
                  )}
                  {selectedShopkeeper.outstandingDebtPaise === 0 &&
                    selectedShopkeeper.advanceCreditPaise === 0 && (
                      <span className="text-slate-500">Settled (₹0 balance)</span>
                    )}
                </div>
              )}
            </div>

            <div>
              <Label required>Amount Received (₹)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="5000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label required>Payment Date</Label>
              <Input
                type="date"
                required
                value={form.paymentDate}
                onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
              />
            </div>
            <div>
              <Label required>Payment Method</Label>
              <Select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Reference Number</Label>
              <Input
                value={form.referenceNumber}
                onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                placeholder="UPI ID / NEFT / Receipt #"
              />
            </div>
          </div>

          {/* Allocation Options */}
          {form.shopkeeperId && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <Label className="mb-1">How should this payment be applied?</Label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, allocationMode: 'auto' })}
                  className={`rounded-lg border px-3 py-2 text-left font-medium cursor-pointer ${
                    form.allocationMode === 'auto'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Auto-Settle Debt
                  <span className="block text-[11px] opacity-80 font-normal">
                    Applies to selected or oldest unpaid bills
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, allocationMode: 'manual' })}
                  className={`rounded-lg border px-3 py-2 text-left font-medium cursor-pointer ${
                    form.allocationMode === 'manual'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Split Across Bills
                  <span className="block text-[11px] opacity-80 font-normal">
                    Choose exact amounts per transaction
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, allocationMode: 'advance' })}
                  className={`rounded-lg border px-3 py-2 text-left font-medium cursor-pointer ${
                    form.allocationMode === 'advance'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Advance Credit
                  <span className="block text-[11px] opacity-80 font-normal">
                    Keep as advance for future goods
                  </span>
                </button>
              </div>

              {form.allocationMode === 'auto' && openTransactions.length > 0 && (
                <div>
                  <Label>Related Transaction (Optional — defaults to oldest first)</Label>
                  <Select
                    value={form.relatedTransactionId}
                    onChange={(e) => setForm({ ...form, relatedTransactionId: e.target.value })}
                  >
                    <option value="">Auto-allocate oldest unpaid bills first</option>
                    {openTransactions.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.transactionCode} ({formatDate(t.goodsGivenDate)}) — Due:{' '}
                        {formatINR(t.outstandingBalancePaise)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {form.allocationMode === 'manual' && (
                <div className="space-y-2">
                  {openTransactions.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No unpaid bills for this shopkeeper. Full amount will be saved as Advance Credit.
                    </p>
                  ) : (
                    <>
                      {openTransactions.map((t) => (
                        <div
                          key={t._id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
                        >
                          <div className="text-xs">
                            <p className="font-semibold text-slate-900">
                              {t.transactionCode} · {formatDate(t.goodsGivenDate)}
                            </p>
                            <p className="text-red-700">
                              Due: {formatINR(t.outstandingBalancePaise)}
                            </p>
                          </div>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            className="w-32 text-right"
                            placeholder="0"
                            value={form.manualAllocations[t._id] || ''}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                manualAllocations: {
                                  ...form.manualAllocations,
                                  [t._id]: e.target.value,
                                },
                              })
                            }
                          />
                        </div>
                      ))}
                      <p className="text-xs text-slate-600 text-right">
                        Allocated: <strong>{formatINR(manualSumPaise)}</strong> · Remainder to Advance:{' '}
                        <strong className="text-emerald-700">
                          {formatINR(Math.max(0, toPaise(form.amount) - manualSumPaise))}
                        </strong>
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional payment remarks..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={saving}>
              {saving ? 'Recording...' : 'Save Payment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
