import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, MapPin, Trash2 } from 'lucide-react';
import { purchaseService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { Badge } from '@/components/ui/Badge';
import { formatINR, toPaise, paiseToInputString } from '@/utils/currency';
import { formatDate, toInputDate } from '@/utils/date';

const LOCATION_PRESETS = ['Bangalore', 'Chennai', 'Coimbatore', 'Tiruppur', 'Other'];
const UNITS = ['pieces', 'meters', 'sets', 'dozens', 'boxes', 'kg'];

const initialForm = () => ({
  clothName: '',
  category: '',
  supplierName: '',
  locationPreset: 'Bangalore',
  customLocation: '',
  purchaseDate: toInputDate(new Date()),
  quantity: '',
  unit: 'pieces',
  pricePerUnit: '',
  notes: '',
});

export default function ClothPurchases() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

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

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await purchaseService.list({
        page,
        limit: 15,
        search: debouncedSearch,
        location: locationFilter,
        startDate,
        endDate,
      });
      setItems(res.data || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load cloth purchases'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, locationFilter, startDate, endDate]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const openCreate = () => {
    setEditingId(null);
    setForm(initialForm());
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    const isPreset = ['Bangalore', 'Chennai', 'Coimbatore', 'Tiruppur'].includes(p.purchaseLocation);
    setEditingId(p._id);
    setForm({
      clothName: p.clothName || '',
      category: p.category || '',
      supplierName: p.supplierName || '',
      locationPreset: isPreset ? p.purchaseLocation : 'Other',
      customLocation: isPreset ? '' : p.purchaseLocation || '',
      purchaseDate: toInputDate(p.purchaseDate),
      quantity: String(p.quantity || ''),
      unit: p.unit || 'pieces',
      pricePerUnit: paiseToInputString(p.pricePerUnitPaise),
      notes: p.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const computedTotalPaise = (() => {
    const qty = Number(form.quantity);
    const price = toPaise(form.pricePerUnit);
    if (!Number.isFinite(qty) || qty <= 0 || price < 0) return 0;
    return Math.round(qty * price);
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');

    const purchaseLocation =
      form.locationPreset === 'Other' ? form.customLocation.trim() : form.locationPreset;
    if (!purchaseLocation) {
      setFormError('Please enter the custom purchase location / city.');
      setSaving(false);
      return;
    }

    try {
      const payload = {
        clothName: form.clothName,
        category: form.category,
        supplierName: form.supplierName,
        purchaseLocation,
        locationPreset: form.locationPreset,
        purchaseDate: form.purchaseDate,
        quantity: Number(form.quantity),
        unit: form.unit,
        pricePerUnitPaise: toPaise(form.pricePerUnit),
        notes: form.notes,
      };

      if (editingId) {
        await purchaseService.update(editingId, payload);
      } else {
        await purchaseService.create(payload);
      }
      setModalOpen(false);
      loadPurchases();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to save cloth purchase'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    const ok = window.confirm(
      `Delete cloth purchase "${p.clothName}" from ${p.purchaseLocation} (${formatINR(p.totalAmountPaise)})?`
    );
    if (!ok) return;
    setError('');
    try {
      await purchaseService.remove(p._id);
      loadPurchases();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete cloth purchase'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cloth Purchases</h1>
          <p className="text-sm text-slate-600">
            Track cloth stock purchased from suppliers across Bangalore, Chennai, Coimbatore, Tiruppur, and other cities.
          </p>
        </div>
        <Button onClick={openCreate} size="lg">
          <Plus className="h-4 w-4" />
          Add Cloth
        </Button>
      </div>

      {/* Search & Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search cloth name, supplier, category, or city..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">All Locations</option>
            <option value="Bangalore">Bangalore</option>
            <option value="Chennai">Chennai</option>
            <option value="Coimbatore">Coimbatore</option>
            <option value="Tiruppur">Tiruppur</option>
            <option value="Other">Other Locations</option>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              title="From Date"
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              title="To Date"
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
                <th className="px-4 py-3">Purchase Date</th>
                <th className="px-4 py-3">Cloth &amp; Category</th>
                <th className="px-4 py-3">Supplier &amp; City</th>
                <th className="px-4 py-3 text-right">Quantity</th>
                <th className="px-4 py-3 text-right">Price / Unit</th>
                <th className="px-4 py-3 text-right">Total Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading purchases...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No cloth purchases recorded yet. Click &ldquo;+ Add Cloth&rdquo; to record a purchase.
                  </td>
                </tr>
              ) : (
                items.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {formatDate(p.purchaseDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.clothName}</p>
                      <p className="text-xs text-slate-500">{p.category}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{p.supplierName}</p>
                      <Badge variant="outline" className="mt-1">
                        <MapPin className="h-3 w-3" />
                        {p.purchaseLocation}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-800">
                      {p.quantity} {p.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {formatINR(p.pricePerUnitPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatINR(p.totalAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(p)} title="Edit">
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(p)} title="Delete">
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

      {/* Add / Edit Cloth Purchase Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Cloth Purchase' : 'Add Cloth Purchase'}
        subtitle="Record cloth stock bought from wholesale suppliers."
      >
        {formError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label required>Cloth Name</Label>
              <Input
                required
                value={form.clothName}
                onChange={(e) => setForm({ ...form, clothName: e.target.value })}
                placeholder="e.g., Cotton Shirts"
              />
            </div>
            <div>
              <Label required>Category</Label>
              <Input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="e.g., Shirts, Sarees, Dhotis"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label required>Supplier Name</Label>
              <Input
                required
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                placeholder="e.g., ABC Wholesale"
              />
            </div>
            <div>
              <Label required>Purchase Date</Label>
              <Input
                type="date"
                required
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label required>Purchase Location / City</Label>
              <Select
                value={form.locationPreset}
                onChange={(e) => setForm({ ...form, locationPreset: e.target.value })}
              >
                {LOCATION_PRESETS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </Select>
            </div>
            {form.locationPreset === 'Other' && (
              <div>
                <Label required>Custom City / Location</Label>
                <Input
                  required
                  value={form.customLocation}
                  onChange={(e) => setForm({ ...form, customLocation: e.target.value })}
                  placeholder="e.g., Erode, Surat, Salem"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label required>Quantity</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                placeholder="100"
              />
            </div>
            <div>
              <Label required>Unit</Label>
              <Select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label required>Price per Unit (₹)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.pricePerUnit}
                onChange={(e) => setForm({ ...form, pricePerUnit: e.target.value })}
                placeholder="150"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">Total Purchase Amount</span>
            <span className="text-xl font-bold text-slate-900 tabular-nums">
              {formatINR(computedTotalPaise)}
            </span>
          </div>

          <div>
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Transport, bundle count, quality notes..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Purchase' : 'Save Purchase'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
