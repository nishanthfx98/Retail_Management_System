import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Wallet, CheckCircle2, BookOpen, IndianRupee } from 'lucide-react';
import { reportService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { BalanceBadge } from '@/components/BalanceBadge';
import { formatINR } from '@/utils/currency';
import { formatDate } from '@/utils/date';

const TABS = [
  { key: 'all', label: 'All Shopkeepers' },
  { key: 'debt', label: 'Debt (Red)' },
  { key: 'credit', label: 'Advance Credit (Green)' },
  { key: 'settled', label: 'Settled' },
];

export default function DebtCredit() {
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState({ summary: {}, shopkeepers: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reportService.getOutstanding({ filter });
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load debt & credit balances'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { summary = {}, shopkeepers = [] } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Debt &amp; Advance Credit</h1>
        <p className="text-sm text-slate-600">
          Track money owed by shopkeepers (Debt in <span className="text-red-700 font-semibold">RED</span>) separately from unadjusted advance deposits (Credit in{' '}
          <span className="text-emerald-700 font-semibold">GREEN</span>).
        </p>
      </div>

      {/* Clear Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Debt (Receivable)"
          value={formatINR(summary.totalDebtPaise)}
          subtitle={`${summary.debtorCount || 0} shopkeepers owe money`}
          icon={AlertCircle}
          tone="debt"
        />
        <StatCard
          title="Total Advance Credit"
          value={formatINR(summary.totalCreditPaise)}
          subtitle={`${summary.creditCount || 0} shopkeepers hold advance`}
          icon={Wallet}
          tone="credit"
        />
        <StatCard
          title="Settled Accounts"
          value={String(summary.settledCount || 0)}
          subtitle="Zero debt & zero advance"
          icon={CheckCircle2}
          tone="navy"
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
              filter === t.key
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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
                <th className="px-4 py-3">Shopkeeper</th>
                <th className="px-4 py-3 text-right">Total Purchases</th>
                <th className="px-4 py-3 text-right">Payments Received</th>
                <th className="px-4 py-3 text-right text-red-700">Outstanding Debt</th>
                <th className="px-4 py-3 text-right text-emerald-700">Advance Credit</th>
                <th className="px-4 py-3">Last Supplied / Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Loading balances...
                  </td>
                </tr>
              ) : shopkeepers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No shopkeepers match this filter.
                  </td>
                </tr>
              ) : (
                shopkeepers.map((sk) => (
                  <tr key={sk._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{sk.name}</p>
                      <p className="text-xs text-slate-500">
                        {sk.shopName} · {sk.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-900">
                      {formatINR(sk.totalSuppliedPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-900">
                      {formatINR(sk.totalReceivedPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-red-700">
                      {sk.outstandingDebtPaise > 0 ? formatINR(sk.outstandingDebtPaise) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                      {sk.advanceCreditPaise > 0 ? formatINR(sk.advanceCreditPaise) : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      <div>Supplied: {formatDate(sk.lastSuppliedDate)}</div>
                      <div>Paid: {formatDate(sk.lastPaymentDate)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <BalanceBadge
                        debtPaise={sk.outstandingDebtPaise}
                        creditPaise={sk.advanceCreditPaise}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <Link to={`/payments?new=1&shopkeeperId=${sk._id}`}>
                          <Button size="sm" variant="outline">
                            <IndianRupee className="h-3.5 w-3.5" />
                            Pay
                          </Button>
                        </Link>
                        <Link to={`/ledger?shopkeeperId=${sk._id}`}>
                          <Button size="sm" variant="outline">
                            <BookOpen className="h-3.5 w-3.5" />
                            Ledger
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
