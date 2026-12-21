const assert = require('assert');
const http = require('http');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const app = require('../app');
const User = require('../models/User');
const Shopkeeper = require('../models/Shopkeeper');
const ClothPurchase = require('../models/ClothPurchase');
const Transaction = require('../models/Transaction');
const TransactionItem = require('../models/TransactionItem');
const Payment = require('../models/Payment');
const LedgerEntry = require('../models/LedgerEntry');
const AuditLog = require('../models/AuditLog');
const { toPaise, fromPaise, calcLineTotalPaise } = require('../utils/money');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/cbms_financial_test';

function request(baseUrl, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode, body: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  process.env.NODE_ENV = 'test';
  await connectDB(TEST_DB_URI);

  await Promise.all([
    User.deleteMany({}),
    Shopkeeper.deleteMany({}),
    ClothPurchase.deleteMany({}),
    Transaction.deleteMany({}),
    TransactionItem.deleteMany({}),
    Payment.deleteMany({}),
    LedgerEntry.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unit checks on paise arithmetic
    assert.strictEqual(toPaise(150.55), 15055);
    assert.strictEqual(toPaise('19.99'), 1999);
    assert.strictEqual(fromPaise(15055), 150.55);
    assert.strictEqual(calcLineTotalPaise(100, 15000), 1500000);

    // 2. Auth register & login & settings update
    const regRes = await request(baseUrl, 'POST', '/api/auth/register', {
      name: 'Ramesh Kumar',
      email: 'ramesh@textiles.in',
      password: 'password123',
      businessName: 'Ramesh Clothing Wholesale',
    });
    assert.strictEqual(regRes.status, 201);
    const token = regRes.body.token;

    const loginRes = await request(baseUrl, 'POST', '/api/auth/login', {
      email: 'ramesh@textiles.in',
      password: 'password123',
    });
    assert.strictEqual(loginRes.status, 200);

    const setRes = await request(
      baseUrl,
      'PUT',
      '/api/auth/settings',
      { businessPhone: '9876500000' },
      token
    );
    assert.strictEqual(setRes.status, 200);
    assert.strictEqual(setRes.body.user.businessPhone, '9876500000');

    // 3. Cloth Purchase create + update
    const purRes = await request(
      baseUrl,
      'POST',
      '/api/purchases',
      {
        clothName: 'Cotton Shirts',
        category: 'Shirts',
        supplierName: 'ABC Wholesale',
        purchaseLocation: 'Bangalore',
        purchaseDate: '2026-12-10',
        quantity: 100,
        unit: 'pieces',
        pricePerUnitPaise: 15000,
      },
      token
    );
    assert.strictEqual(purRes.status, 201);
    assert.strictEqual(purRes.body.data.totalAmountPaise, 1500000);

    const purUpdate = await request(
      baseUrl,
      'PUT',
      `/api/purchases/${purRes.body.data._id}`,
      {
        clothName: 'Cotton Shirts',
        category: 'Shirts',
        supplierName: 'ABC Wholesale',
        purchaseLocation: 'Tiruppur',
        purchaseDate: '2026-12-10',
        quantity: 100,
        unit: 'pieces',
        pricePerUnitPaise: 15000,
      },
      token
    );
    assert.strictEqual(purUpdate.status, 200);
    assert.strictEqual(purUpdate.body.data.purchaseLocation, 'Tiruppur');

    // 4. Create Shopkeeper
    const skRes = await request(
      baseUrl,
      'POST',
      '/api/shopkeepers',
      {
        name: 'Suresh',
        shopName: 'Suresh Fashion Point',
        phone: '9876543210',
        address: 'MG Road, Salem',
      },
      token
    );
    assert.strictEqual(skRes.status, 201);
    const shopkeeperId = skRes.body.data._id;

    // 5. Supply goods worth ₹15,000 on Dec 10 with 0 initial payment
    const txn1Res = await request(
      baseUrl,
      'POST',
      '/api/transactions',
      {
        shopkeeperId,
        items: [
          {
            clothPurchaseId: purRes.body.data._id,
            clothName: 'Cotton Shirts',
            category: 'Shirts',
            quantity: 100,
            unit: 'pieces',
            pricePerUnitPaise: 15000,
          },
        ],
        goodsGivenDate: '2026-12-10',
        initialPaymentPaise: 0,
      },
      token
    );
    assert.strictEqual(txn1Res.status, 201);
    assert.strictEqual(txn1Res.body.data.transaction.outstandingBalancePaise, 1500000);

    // 6. Payments: ₹3,000 on Dec 18, then backdated ₹5,000 on Dec 15
    const payDec18 = await request(
      baseUrl,
      'POST',
      '/api/payments',
      {
        shopkeeperId,
        amountPaise: 300000,
        paymentDate: '2026-12-18',
        paymentMethod: 'Cash',
        relatedTransactionId: txn1Res.body.data.transaction._id,
      },
      token
    );
    assert.strictEqual(payDec18.status, 201);

    const payDec15 = await request(
      baseUrl,
      'POST',
      '/api/payments',
      {
        shopkeeperId,
        amountPaise: 500000,
        paymentDate: '2026-12-15',
        paymentMethod: 'UPI',
        relatedTransactionId: txn1Res.body.data.transaction._id,
      },
      token
    );
    assert.strictEqual(payDec15.status, 201);
    assert.strictEqual(payDec15.body.data.shopkeeper.outstandingDebtPaise, 700000);

    // Verify chronological Customer Ledger running balances even with backdated entry
    const ledgerRes = await request(baseUrl, 'GET', `/api/ledger/${shopkeeperId}`, null, token);
    assert.strictEqual(ledgerRes.status, 200);
    const entries = ledgerRes.body.data.entries;
    assert.strictEqual(entries.length, 3);
    assert.strictEqual(entries[0].runningBalancePaise, 1500000); // Dec 10
    assert.strictEqual(entries[1].runningBalancePaise, 1000000); // Dec 15
    assert.strictEqual(entries[2].runningBalancePaise, 700000);  // Dec 18

    // 7. Overpayment creates Advance Credit (pay ₹10,000 against ₹7,000 debt => ₹3,000 advance)
    const payOver = await request(
      baseUrl,
      'POST',
      '/api/payments',
      {
        shopkeeperId,
        amountPaise: 1000000,
        paymentDate: '2026-12-19',
        paymentMethod: 'Bank Transfer',
        allocationMode: 'auto',
      },
      token
    );
    assert.strictEqual(payOver.status, 201);
    assert.strictEqual(payOver.body.data.shopkeeper.outstandingDebtPaise, 0);
    assert.strictEqual(payOver.body.data.shopkeeper.advanceCreditPaise, 300000);

    // 8. Multi-item transaction with initial payment + auto-consumed advance credit
    const txn2Res = await request(
      baseUrl,
      'POST',
      '/api/transactions',
      {
        shopkeeperId,
        items: [
          { clothName: 'Linen Pants', category: 'Pants', quantity: 10, unit: 'pieces', pricePerUnitPaise: 40000 },
          { clothName: 'Silk Sarees', category: 'Sarees', quantity: 4, unit: 'pieces', pricePerUnitPaise: 100000 },
        ],
        goodsGivenDate: '2026-12-20',
        initialPaymentPaise: 100000, // ₹1,000 initial payment
        paymentMethod: 'Cash',
      },
      token
    );
    // Total ₹8,000 - ₹3,000 advance - ₹1,000 initial payment = ₹4,000 remaining debt
    assert.strictEqual(txn2Res.status, 201);
    assert.strictEqual(txn2Res.body.data.transaction.totalAmountPaise, 800000);
    assert.strictEqual(txn2Res.body.data.transaction.advanceAppliedPaise, 300000);
    assert.strictEqual(txn2Res.body.data.transaction.outstandingBalancePaise, 400000);
    assert.strictEqual(txn2Res.body.data.shopkeeper.outstandingDebtPaise, 400000);
    assert.strictEqual(txn2Res.body.data.shopkeeper.advanceCreditPaise, 0);

    // 9. Edit Transaction #2 (increase quantity to ₹10,000 total => debt becomes ₹6,000)
    const txn2Edit = await request(
      baseUrl,
      'PUT',
      `/api/transactions/${txn2Res.body.data.transaction._id}`,
      {
        items: [
          { clothName: 'Linen Pants', category: 'Pants', quantity: 15, unit: 'pieces', pricePerUnitPaise: 40000 },
          { clothName: 'Silk Sarees', category: 'Sarees', quantity: 4, unit: 'pieces', pricePerUnitPaise: 100000 },
        ],
        goodsGivenDate: '2026-12-20',
        notes: 'Updated pant qty',
      },
      token
    );
    assert.strictEqual(txn2Edit.status, 200);
    assert.strictEqual(txn2Edit.body.data.transaction.totalAmountPaise, 1000000);
    assert.strictEqual(txn2Edit.body.data.transaction.outstandingBalancePaise, 600000);
    assert.strictEqual(txn2Edit.body.data.shopkeeper.outstandingDebtPaise, 600000);

    // 10. Create 3rd transaction (₹5,000) and test manual multi-transaction allocation
    const txn3Res = await request(
      baseUrl,
      'POST',
      '/api/transactions',
      {
        shopkeeperId,
        items: [{ clothName: 'Dhotis', category: 'Traditional', quantity: 25, unit: 'pieces', pricePerUnitPaise: 20000 }],
        goodsGivenDate: '2026-12-21',
        initialPaymentPaise: 0,
      },
      token
    );
    assert.strictEqual(txn3Res.status, 201);

    const payManual = await request(
      baseUrl,
      'POST',
      '/api/payments',
      {
        shopkeeperId,
        amountPaise: 500000, // ₹5,000 split ₹2,000 to txn2 + ₹3,000 to txn3
        paymentDate: '2026-12-21',
        paymentMethod: 'UPI',
        allocationMode: 'manual',
        allocations: [
          { transactionId: txn2Res.body.data.transaction._id, amountPaise: 200000 },
          { transactionId: txn3Res.body.data.transaction._id, amountPaise: 300000 },
        ],
      },
      token
    );
    assert.strictEqual(payManual.status, 201);
    assert.strictEqual(payManual.body.data.shopkeeper.outstandingDebtPaise, 600000); // ₹4,000 + ₹2,000

    // 11. Dashboard & Reports
    const dashRes = await request(baseUrl, 'GET', '/api/dashboard/stats', null, token);
    assert.strictEqual(dashRes.status, 200);
    assert.strictEqual(dashRes.body.data.summary.totalGoodsSuppliedPaise, 3000000); // ₹15k + ₹10k + ₹5k
    assert.strictEqual(dashRes.body.data.summary.totalAmountReceivedPaise, 2400000); // ₹3k+5k+10k+1k+5k
    assert.strictEqual(dashRes.body.data.summary.totalOutstandingDebtPaise, 600000);

    const reportSales = await request(baseUrl, 'GET', '/api/reports/sales', null, token);
    assert.strictEqual(reportSales.status, 200);
    assert.strictEqual(reportSales.body.data.purchasesByLocation[0].location, 'Tiruppur');

    // 12. DELETE APIs verification
    // 12a. Get & Delete manual payment (₹5,000) -> restores ₹5,000 debt (₹6,000 -> ₹11,000)
    const payGet = await request(baseUrl, 'GET', `/api/payments/${payManual.body.data.payment._id}`, null, token);
    assert.strictEqual(payGet.status, 200);

    const payDel = await request(baseUrl, 'DELETE', `/api/payments/${payManual.body.data.payment._id}`, null, token);
    assert.strictEqual(payDel.status, 200);
    assert.strictEqual(payDel.body.data.shopkeeper.outstandingDebtPaise, 1100000); // ₹6k + ₹5k

    // 12b. Delete txn3 (₹5,000) -> debt drops back to ₹6,000
    const txn3Del = await request(baseUrl, 'DELETE', `/api/transactions/${txn3Res.body.data.transaction._id}`, null, token);
    assert.strictEqual(txn3Del.status, 200);
    assert.strictEqual(txn3Del.body.data.shopkeeper.outstandingDebtPaise, 600000);

    // 12c. Delete payOver (₹10,000 which had generated ₹3,000 advance consumed by txn2)
    // Deleting payOver must restore ₹7,000 debt on txn1 AND reverse the ₹3,000 advance applied to txn2
    // Total supplied = 15,000 + 10,000 = 25,000; Total received = 3k + 5k + 1k = 9,000 => net debt = 16,000
    const payOverDel = await request(baseUrl, 'DELETE', `/api/payments/${payOver.body.data.payment._id}`, null, token);
    assert.strictEqual(payOverDel.status, 200);
    assert.strictEqual(payOverDel.body.data.shopkeeper.outstandingDebtPaise, 1600000);
    assert.strictEqual(payOverDel.body.data.shopkeeper.advanceCreditPaise, 0);

    // 12d. Delete Cloth Purchase (detaches TransactionItem link safely)
    const purDel = await request(baseUrl, 'DELETE', `/api/purchases/${purRes.body.data._id}`, null, token);
    assert.strictEqual(purDel.status, 200);
    const purCheck = await request(baseUrl, 'GET', `/api/purchases/${purRes.body.data._id}`, null, token);
    assert.strictEqual(purCheck.status, 404);

    // 12e. Delete Shopkeeper guard (409 when transactions exist) & force delete
    const skDelGuard = await request(baseUrl, 'DELETE', `/api/shopkeepers/${shopkeeperId}`, null, token);
    assert.strictEqual(skDelGuard.status, 409);

    const skDelForce = await request(baseUrl, 'DELETE', `/api/shopkeepers/${shopkeeperId}?force=true`, null, token);
    assert.strictEqual(skDelForce.status, 200);

    // 12f. Delete clean shopkeeper without force succeeds with 200
    const sk2Res = await request(
      baseUrl,
      'POST',
      '/api/shopkeepers',
      { name: 'Clean Shopkeeper', shopName: 'Clean Shop', phone: '9000000000' },
      token
    );
    assert.strictEqual(sk2Res.status, 201);
    const sk2Del = await request(baseUrl, 'DELETE', `/api/shopkeepers/${sk2Res.body.data._id}`, null, token);
    assert.strictEqual(sk2Del.status, 200);

    console.log('ALL BACKEND FINANCIAL & API TESTS PASSED');
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
