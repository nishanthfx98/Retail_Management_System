import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { shopkeeperService, ledgerService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { BalanceBadge } from '@/components/BalanceBadge';
import { formatINR, fromPaise } from '@/utils/currency';
import { formatDate } from '@/utils/date';
import { downloadCsv } from '@/utils/csv';

function formatRunningBalance(paise) {
  if (paise > 0) return { label: formatINR(paise), tone: 'text-red-700', tag: 'Debt' };
  if (paise < 0) return { label: formatINR(Math.abs(paise)), tone: 'text-emerald-700', tag: 'Advance Credit' };
  return { label: formatINR(0), tone: 'text-slate-600', tag: 'Settled' };
}

export default function CustomerLedger() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [shopkeepers, setShopkeepers] = useState([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('shopkeeperId') || '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    shopkeeperService
      .list({ limit: 100 })
      .then((res) => {
        const list = res.data || [];
        setShopkeepers(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0]._id);
        }
      })
      .catch(() => {});
  }, []);

  const loadLedger = useCallback(async () => {
    if (!selectedId) {
      setLedger(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await ledgerService.getByShopkeeper(selectedId, {
        startDate,
        endDate,
      });
      setLedger(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load customer ledger'));
    } finally {
      setLoading(false);
    }
  }, [selectedId, startDate, endDate]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleSelectShopkeeper = (id) => {
    setSelectedId(id);
    if (id) {
      setSearchParams({ shopkeeperId: id }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleExportCsv = () => {
    if (!ledger) return;
    const skName = ledger.shopkeeper?.name || 'shopkeeper';
    const headers = ['Date', 'Reference', 'Description', 'Debit (INR)', 'Credit (INR)', 'Balance (INR)', 'Balance Type'];
    const rows = (ledger.entries || []).map((e) => {
      const bal = e.runningBalancePaise;
      const type = bal > 0 ? 'Debt' : bal < 0 ? 'Advance Credit' : 'Settled';
      return [
        formatDate(e.entryDate),
        e.referenceCode || '',
        e.description,
        e.debitPaise > 0 ? fromPaise(e.debitPaise) : '',
        e.creditPaise > 0 ? fromPaise(e.creditPaise) : '',
        fromPaise(Math.abs(bal)),
        type,
      ];
    });
    downloadCsv(`ledger-${skName.replace(/\s+/g, '-').toLowerCase()}.csv`, headers, rows);
  };

  const sk = ledger?.shopkeeper;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Ledger (Khata)</h1>
          <p className="text-sm text-slate-600">
            Complete chronological debit, credit, and running outstanding balance for each shopkeeper.
          </p>
        </div>
        {ledger && (
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export Ledger CSV
          </Button>
        )}
      </div>

      {/* Selector & Date Range Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-2">
            <Label>Select Shopkeeper</Label>
            <Select
              value={selectedId}
              onChange={(e) => handleSelectShopkeeper(e.target.value)}
            >
              <option value="">-- Choose Shopkeeper --</option>
              {shopkeepers.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} — {s.shopName} ({s.phone})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>From Date</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <Label>To Date</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {sk && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="text-lg">
                {sk.name} — <span className="text-slate-500 font-normal">{sk.shopName}</span>
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Phone: {sk.phone}
                {sk.address ? ` · ${sk.address}` : ''}
              </p>
            </div>
            <BalanceBadge
              debtPaise={sk.outstandingDebtPaise}
              creditPaise={sk.advanceCreditPaise}
            />
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Total Supplied (Debit)</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {formatINR(sk.totalSuppliedPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Received (Credit)</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {formatINR(sk.totalReceivedPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-red-700 font-medium">Outstanding Debt</p>
              <p className="text-lg font-bold text-red-700 tabular-nums">
                {formatINR(sk.outstandingDebtPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-700 font-medium">Advance Credit</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">
                {formatINR(sk.advanceCreditPaise)}
              </p>
            </div>
          </CardContent>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Credit</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {startDate && (
                  <tr className="bg-slate-50/70 font-medium">
                    <td className="px-4 py-2.5 text-xs text-slate-500">Opening</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      Opening balance before {formatDate(startDate)}
                    </td>
                    <td className="px-4 py-2.5 text-right">—</td>
                    <td className="px-4 py-2.5 text-right">—</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                      {(() => {
                        const b = formatRunningBalance(ledger.openingBalancePaise);
                        return (
                          <span className={b.tone}>
                            {b.label} <span className="text-xs font-normal">({b.tag})</span>
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                )}

                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Loading ledger entries...
                    </td>
                  </tr>
                ) : (ledger?.entries || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No ledger entries found for this shopkeeper in the selected period.
                    </td>
                  </tr>
                ) : (
                  ledger.entries.map((entry) => {
                    const bal = formatRunningBalance(entry.runningBalancePaise);
                    return (
                      <tr key={entry._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">
                          {formatDate(entry.entryDate)}
                        </td>
                        <td className="px-4 py-3 text-slate-800">
                          <span>{entry.description}</span>
                          {entry.referenceCode && (
                            <span className="ml-2 text-xs text-slate-400">
                              #{entry.referenceCode}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                          {entry.debitPaise > 0 ? formatINR(entry.debitPaise) : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                          {entry.creditPaise > 0 ? formatINR(entry.creditPaise) : '-'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span className={`font-bold tabular-nums ${bal.tone}`}>
                            {bal.label}
                          </span>
                          <span className="block text-[11px] text-slate-500">{bal.tag}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
