import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { reportService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { BalanceBadge } from '@/components/BalanceBadge';
import { formatINR, fromPaise } from '@/utils/currency';
import { downloadCsv } from '@/utils/csv';

export default function Reports() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [salesReport, setSalesReport] = useState(null);
  const [outstandingReport, setOutstandingReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sales, outstanding] = await Promise.all([
        reportService.getSales({ startDate, endDate }),
        reportService.getOutstanding({ filter: 'all' }),
      ]);
      setSalesReport(sales);
      setOutstandingReport(outstanding);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load reports'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportMonthlyCsv = () => {
    const rows = (salesReport?.monthlyBreakdown || []).map((m) => [
      m.label,
      fromPaise(m.purchasedPaise),
      fromPaise(m.suppliedPaise),
      fromPaise(m.receivedPaise),
      m.transactionCount,
      m.paymentCount,
    ]);
    downloadCsv(
      'monthly-business-report.csv',
      ['Month', 'Purchased (INR)', 'Supplied (INR)', 'Received (INR)', 'Transactions', 'Payments'],
      rows
    );
  };

  const exportOutstandingCsv = () => {
    const rows = (outstandingReport?.shopkeepers || []).map((s) => [
      s.name,
      s.shopName,
      s.phone,
      fromPaise(s.totalSuppliedPaise),
      fromPaise(s.totalReceivedPaise),
      fromPaise(s.outstandingDebtPaise),
      fromPaise(s.advanceCreditPaise),
    ]);
    downloadCsv(
      'shopkeeper-outstanding-report.csv',
      ['Shopkeeper', 'Shop', 'Phone', 'Supplied (INR)', 'Received (INR)', 'Debt (INR)', 'Advance Credit (INR)'],
      rows
    );
  };

  const totals = salesReport?.totals || {};
  const chartData = (salesReport?.monthlyBreakdown || []).map((m) => ({
    label: m.label,
    Purchased: fromPaise(m.purchasedPaise),
    Supplied: fromPaise(m.suppliedPaise),
    Received: fromPaise(m.receivedPaise),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Reports &amp; Exports</h1>
          <p className="text-sm text-slate-600">
            Analyze purchases by city, sales vs collections, payment methods, and shopkeeper dues.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportMonthlyCsv} disabled={!salesReport}>
            <Download className="h-4 w-4" />
            Export Monthly CSV
          </Button>
          <Button variant="outline" onClick={exportOutstandingCsv} disabled={!outstandingReport}>
            <Download className="h-4 w-4" />
            Export Balances CSV
          </Button>
        </div>
      </div>

      {/* Date Range */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <Label>From Date</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <Label>To Date</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
            >
              Reset Dates
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Generating reports...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Cloth Purchases (Period)"
              value={formatINR(totals.totalPurchasedPaise)}
              subtitle={`${totals.purchaseCount || 0} purchase bills`}
              tone="navy"
            />
            <StatCard
              title="Goods Supplied (Period)"
              value={formatINR(totals.totalSuppliedPaise)}
              subtitle={`${totals.transactionCount || 0} supply transactions`}
              tone="blue"
            />
            <StatCard
              title="Payments Received (Period)"
              value={formatINR(totals.totalReceivedPaise)}
              subtitle={`${totals.paymentCount || 0} payments`}
              tone="credit"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Monthly Trend (Purchases vs Supplied vs Received)</CardTitle>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No data available for the selected date range.
                </p>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Purchased" fill="#64748b" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Supplied" fill="#0f172a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Received" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Cloth Purchases by City / Location</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left">City / Location</th>
                      <th className="px-4 py-2.5 text-right">Bills</th>
                      <th className="px-4 py-2.5 text-right">Total Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(salesReport?.purchasesByLocation || []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                          No purchases in range.
                        </td>
                      </tr>
                    ) : (
                      salesReport.purchasesByLocation.map((loc) => (
                        <tr key={loc.location}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {loc.location}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {loc.purchaseCount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                            {formatINR(loc.totalAmountPaise)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Collections by Payment Method</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Method</th>
                      <th className="px-4 py-2.5 text-right">Payments</th>
                      <th className="px-4 py-2.5 text-right">Total Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(salesReport?.paymentsByMethod || []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                          No payments in range.
                        </td>
                      </tr>
                    ) : (
                      salesReport.paymentsByMethod.map((pm) => (
                        <tr key={pm.method}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{pm.method}</td>
                          <td className="px-4 py-2.5 text-right text-slate-600">{pm.count}</td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-700">
                            {formatINR(pm.totalAmountPaise)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Outstanding Balances Report</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Shopkeeper</th>
                    <th className="px-4 py-2.5 text-right">Supplied</th>
                    <th className="px-4 py-2.5 text-right">Received</th>
                    <th className="px-4 py-2.5 text-right">Debt / Advance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(outstandingReport?.shopkeepers || []).map((sk) => (
                    <tr key={sk._id}>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-slate-900">{sk.name}</span>{' '}
                        <span className="text-xs text-slate-500">({sk.shopName})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatINR(sk.totalSuppliedPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatINR(sk.totalReceivedPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <BalanceBadge
                          debtPaise={sk.outstandingDebtPaise}
                          creditPaise={sk.advanceCreditPaise}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
