const mongoose = require('mongoose');
const ClothPurchase = require('../models/ClothPurchase');
const Transaction = require('../models/Transaction');
const Payment = require('../models/Payment');
const Shopkeeper = require('../models/Shopkeeper');

function buildDateMatch(field, startDate, endDate) {
  if (!startDate && !endDate) return {};
  const range = {};
  if (startDate) range.$gte = new Date(startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return { [field]: range };
}

async function getSalesReport(req, res, next) {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user._id);
    const { startDate = '', endDate = '' } = req.query;

    const txnMatch = { ownerId, ...buildDateMatch('goodsGivenDate', startDate, endDate) };
    const payMatch = { ownerId, ...buildDateMatch('paymentDate', startDate, endDate) };
    const purchaseMatch = { ownerId, ...buildDateMatch('purchaseDate', startDate, endDate) };

    const [
      salesByMonth,
      paymentsByMonth,
      purchasesByMonth,
      purchasesByLocation,
      paymentsByMethod,
      totalsSales,
      totalsPayments,
      totalsPurchases,
    ] = await Promise.all([
      Transaction.aggregate([
        { $match: txnMatch },
        {
          $group: {
            _id: {
              year: { $year: '$goodsGivenDate' },
              month: { $month: '$goodsGivenDate' },
            },
            suppliedPaise: { $sum: '$totalAmountPaise' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Payment.aggregate([
        { $match: payMatch },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            receivedPaise: { $sum: '$amountPaise' },
            paymentCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      ClothPurchase.aggregate([
        { $match: purchaseMatch },
        {
          $group: {
            _id: {
              year: { $year: '$purchaseDate' },
              month: { $month: '$purchaseDate' },
            },
            purchasedPaise: { $sum: '$totalAmountPaise' },
            purchaseCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      ClothPurchase.aggregate([
        { $match: purchaseMatch },
        {
          $group: {
            _id: '$purchaseLocation',
            totalAmountPaise: { $sum: '$totalAmountPaise' },
            totalQuantity: { $sum: '$quantity' },
            purchaseCount: { $sum: 1 },
          },
        },
        { $sort: { totalAmountPaise: -1 } },
      ]),
      Payment.aggregate([
        { $match: payMatch },
        {
          $group: {
            _id: '$paymentMethod',
            totalAmountPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalAmountPaise: -1 } },
      ]),
      Transaction.aggregate([
        { $match: txnMatch },
        {
          $group: {
            _id: null,
            totalSuppliedPaise: { $sum: '$totalAmountPaise' },
            count: { $sum: 1 },
          },
        },
      ]),
      Payment.aggregate([
        { $match: payMatch },
        {
          $group: {
            _id: null,
            totalReceivedPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 },
          },
        },
      ]),
      ClothPurchase.aggregate([
        { $match: purchaseMatch },
        {
          $group: {
            _id: null,
            totalPurchasedPaise: { $sum: '$totalAmountPaise' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const monthMap = new Map();
    const ensureMonth = (y, m) => {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (!monthMap.has(key)) {
        const d = new Date(y, m - 1, 1);
        monthMap.set(key, {
          monthKey: key,
          label: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
          suppliedPaise: 0,
          receivedPaise: 0,
          purchasedPaise: 0,
          transactionCount: 0,
          paymentCount: 0,
        });
      }
      return monthMap.get(key);
    };

    for (const r of salesByMonth) {
      const row = ensureMonth(r._id.year, r._id.month);
      row.suppliedPaise = r.suppliedPaise;
      row.transactionCount = r.transactionCount;
    }
    for (const r of paymentsByMonth) {
      const row = ensureMonth(r._id.year, r._id.month);
      row.receivedPaise = r.receivedPaise;
      row.paymentCount = r.paymentCount;
    }
    for (const r of purchasesByMonth) {
      const row = ensureMonth(r._id.year, r._id.month);
      row.purchasedPaise = r.purchasedPaise;
    }

    const monthlyBreakdown = Array.from(monthMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );

    res.json({
      success: true,
      data: {
        totals: {
          totalSuppliedPaise: totalsSales[0]?.totalSuppliedPaise || 0,
          transactionCount: totalsSales[0]?.count || 0,
          totalReceivedPaise: totalsPayments[0]?.totalReceivedPaise || 0,
          paymentCount: totalsPayments[0]?.count || 0,
          totalPurchasedPaise: totalsPurchases[0]?.totalPurchasedPaise || 0,
          purchaseCount: totalsPurchases[0]?.count || 0,
        },
        monthlyBreakdown,
        purchasesByLocation: purchasesByLocation.map((p) => ({
          location: p._id,
          totalAmountPaise: p.totalAmountPaise,
          totalQuantity: p.totalQuantity,
          purchaseCount: p.purchaseCount,
        })),
        paymentsByMethod: paymentsByMethod.map((p) => ({
          method: p._id,
          totalAmountPaise: p.totalAmountPaise,
          count: p.count,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getOutstandingReport(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { filter = 'all' } = req.query;

    const query = { ownerId };
    if (filter === 'debt') {
      query.outstandingDebtPaise = { $gt: 0 };
    } else if (filter === 'credit') {
      query.advanceCreditPaise = { $gt: 0 };
    } else if (filter === 'settled') {
      query.outstandingDebtPaise = 0;
      query.advanceCreditPaise = 0;
    }

    const shopkeepers = await Shopkeeper.find(query)
      .sort({ outstandingDebtPaise: -1, advanceCreditPaise: -1, name: 1 })
      .lean();

    const summary = shopkeepers.reduce(
      (acc, s) => {
        acc.totalSuppliedPaise += s.totalSuppliedPaise || 0;
        acc.totalReceivedPaise += s.totalReceivedPaise || 0;
        acc.totalDebtPaise += s.outstandingDebtPaise || 0;
        acc.totalCreditPaise += s.advanceCreditPaise || 0;
        if (s.outstandingDebtPaise > 0) acc.debtorCount += 1;
        else if (s.advanceCreditPaise > 0) acc.creditCount += 1;
        else acc.settledCount += 1;
        return acc;
      },
      {
        totalSuppliedPaise: 0,
        totalReceivedPaise: 0,
        totalDebtPaise: 0,
        totalCreditPaise: 0,
        debtorCount: 0,
        creditCount: 0,
        settledCount: 0,
      }
    );

    res.json({
      success: true,
      data: {
        summary,
        shopkeepers,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSalesReport,
  getOutstandingReport,
};
