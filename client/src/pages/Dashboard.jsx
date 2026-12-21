import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Truck,
  IndianRupee,
  AlertCircle,
  Wallet,
  Users,
  Plus,
  ArrowRight,
} from 'lucide-react';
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
import { dashboardService } from '@/services/businessService';
import { extractErrorMessage } from '@/services/api';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { TransactionStatusBadge } from '@/components/BalanceBadge';
import { formatINR, fromPaise } from '@/utils/currency';
import { formatDate } from '@/utils/date';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState({ recentTransactions: [], recentPayments: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([dashboardService.getStats(), dashboardService.getRecent(6)])
      .then(([statsData, recentData]) => {
        if (!active) return;
        setStats(statsData);
        setRecent(recentData);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Failed to load dashboard'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading dashboard overview...</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  const summary = stats?.summary || {};
  const outstanding = stats?.outstandingOverview || {};
  const chartData = (stats?.monthlySalesOverview || []).map((m) => ({
    label: m.label,
    Supplied: fromPaise(m.suppliedPaise),
    Received: fromPaise(m.receivedPaise),
    Purchased: fromPaise(m.purchasedPaise),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Dashboard</h1>
          <p className="text-sm text-slate-600">
            Live summary of cloth purchases, goods supplied, payments, and balances.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/purchases?new=1">
            <Button variant="outline">
              <Plus className="h-4 w-4" />
              Add Cloth
            </Button>
          </Link>
          <Link to="/goods-given?new=1">
            <Button>
              <Plus className="h-4 w-4" />
              Add Transaction
            </Button>
          </Link>
          <Link to="/payments?new=1">
            <Button variant="success">
              <Plus className="h-4 w-4" />
              Record Payment
            </Button>
          </Link>
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard
          title="Total Purchase Amount"
          value={formatINR(summary.totalPurchaseAmountPaise)}
          subtitle="Cloth bought from suppliers"
          icon={ShoppingBag}
          tone="navy"
        />
        <StatCard
          title="Total Goods Supplied"
          value={formatINR(summary.totalGoodsSuppliedPaise)}
          subtitle="Supplied to shopkeepers"
          icon={Truck}
          tone="blue"
        />
        <StatCard
          title="Total Amount Received"
          value={formatINR(summary.totalAmountReceivedPaise)}
          subtitle="Cash, UPI & bank payments"
          icon={IndianRupee}
          tone="navy"
        />
        <StatCard
          title="Total Outstanding Debt"
          value={formatINR(summary.totalOutstandingDebtPaise)}
          subtitle={`${outstanding.debtorCount || 0} shopkeepers owe money`}
          icon={AlertCircle}
          tone="debt"
        />
        <StatCard
          title="Total Advance Credit"
          value={formatINR(summary.totalAdvanceCreditPaise)}
          subtitle={`${outstanding.creditCount || 0} shopkeepers with advance`}
          icon={Wallet}
          tone="credit"
        />
        <StatCard
          title="Total Shopkeepers"
          value={String(summary.totalShopkeepers || 0)}
          subtitle={`${outstanding.settledCount || 0} settled accounts`}
          icon={Users}
          tone="navy"
        />
      </div>

      {/* Charts + Outstanding Debt Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Monthly Sales &amp; Collections Overview (6 Months)</CardTitle>
            <Link to="/reports" className="text-xs font-semibold text-slate-700 hover:underline inline-flex items-center gap-1">
              Full Reports <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Purchased" fill="#64748b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Supplied" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Received" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Outstanding Debt Overview</CardTitle>
            <Link to="/debt-credit" className="text-xs font-semibold text-slate-700 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5">
                <p className="text-xs font-medium text-red-700">Debtors</p>
                <p className="text-lg font-bold text-red-800">{outstanding.debtorCount || 0}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                <p className="text-xs font-medium text-emerald-700">Advance</p>
                <p className="text-lg font-bold text-emerald-800">{outstanding.creditCount || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-xs font-medium text-slate-600">Settled</p>
                <p className="text-lg font-bold text-slate-800">{outstanding.settledCount || 0}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Top Shopkeeper Dues
              </p>
              {(outstanding.topDebtors || []).length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No outstanding debts right now.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {outstanding.topDebtors.map((sk) => (
                    <Link
                      key={sk._id}
                      to={`/ledger?shopkeeperId=${sk._id}`}
                      className="flex items-center justify-between py-2.5 hover:bg-slate-50 rounded px-1"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{sk.name}</p>
                        <p className="text-xs text-slate-500 truncate">{sk.shopName}</p>
                      </div>
                      <span className="text-sm font-bold text-red-700 tabular-nums shrink-0">
                        {formatINR(sk.outstandingDebtPaise)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions & Recent Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Recent Goods Given Transactions</CardTitle>
            <Link to="/goods-given" className="text-xs font-semibold text-slate-700 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {recent.recentTransactions.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No transactions recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recent.recentTransactions.map((txn) => (
                  <div key={txn._id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {txn.shopkeeperId?.name || 'Shopkeeper'}{' '}
                        <span className="font-normal text-slate-500">
                          ({txn.transactionCode})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {formatDate(txn.goodsGivenDate)} · {txn.itemsSummary}
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatINR(txn.totalAmountPaise)}
                      </p>
                      <TransactionStatusBadge
                        status={txn.status}
                        outstandingBalancePaise={txn.outstandingBalancePaise}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Payments Received</CardTitle>
            <Link to="/payments" className="text-xs font-semibold text-slate-700 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {recent.recentPayments.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recent.recentPayments.map((pay) => (
                  <div key={pay._id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {pay.shopkeeperId?.name || 'Shopkeeper'}{' '}
                        <span className="font-normal text-slate-500">({pay.paymentMethod})</span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {formatDate(pay.paymentDate)} · {pay.paymentCode}
                        {pay.referenceNumber ? ` · Ref: ${pay.referenceNumber}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-emerald-700 tabular-nums">
                        +{formatINR(pay.amountPaise)}
                      </p>
                      {pay.advanceAmountPaise > 0 && (
                        <p className="text-xs text-emerald-600 tabular-nums">
                          incl. {formatINR(pay.advanceAmountPaise)} advance
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
