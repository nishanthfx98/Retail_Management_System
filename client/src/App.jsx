import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import Dashboard from '@/pages/Dashboard';

const Shopkeepers = lazy(() => import('@/pages/Shopkeepers'));
const ClothPurchases = lazy(() => import('@/pages/ClothPurchases'));
const GoodsGiven = lazy(() => import('@/pages/GoodsGiven'));
const Payments = lazy(() => import('@/pages/Payments'));
const DebtCredit = lazy(() => import('@/pages/DebtCredit'));
const CustomerLedger = lazy(() => import('@/pages/CustomerLedger'));
const Reports = lazy(() => import('@/pages/Reports'));
const Settings = lazy(() => import('@/pages/Settings'));

function PageFallback() {
  return <div className="py-12 text-center text-sm text-slate-500">Loading page...</div>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/shopkeepers" element={<Shopkeepers />} />
                <Route path="/purchases" element={<ClothPurchases />} />
                <Route path="/goods-given" element={<GoodsGiven />} />
                <Route path="/payments" element={<Payments />} />
                <Route path="/debt-credit" element={<DebtCredit />} />
                <Route path="/ledger" element={<CustomerLedger />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
