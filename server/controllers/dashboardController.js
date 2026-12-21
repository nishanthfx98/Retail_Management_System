const mongoose = require('mongoose');
const ClothPurchase = require('../models/ClothPurchase');
const Transaction = require('../models/Transaction');
const Payment = require('../models/Payment');
const Shopkeeper = require('../models/Shopkeeper');

async function getDashboardStats(req, res, next) {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user._id);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [
      purchaseAgg,
      txnAgg,
      paymentAgg,
      shopkeeperAgg,
      monthlySalesAgg,
      monthlyPaymentsAgg,
      monthlyPurchasesAgg,
      topDebtors,
      topCredits,
    ] = await Promise.all([
      ClothPurchase.aggregate([
        { $match: { ownerId } },
        { $group: { _id: null, totalPurchaseAmountPaise: { $sum: '$totalAmountPaise' } } },
      ]),
      Transaction.aggregate([
        { $match: { ownerId } },
        { $group: { _id: null, totalGoodsSuppliedPaise: { $sum: '$totalAmountPaise' } } },
      ]),
      Payment.aggregate([
        { $match: { ownerId } },
        { $group: { _id: null, totalAmountReceivedPaise: { $sum: '$amountPaise' } } },
      ]),
      Shopkeeper.aggregate([
        { $match: { ownerId } },
        {
          $group: {
            _id: null,
            totalShopkeepers: { $sum: 1 },
            totalOutstandingDebtPaise: { $sum: '$outstandingDebtPaise' },
            totalAdvanceCreditPaise: { $sum: '$advanceCreditPaise' },
            debtorCount: {
              $sum: { $cond: [{ $gt: ['$outstandingDebtPaise', 0] }, 1, 0] },
            },
            creditCount: {
              $sum: { $cond: [{ $gt: ['$advanceCreditPaise', 0] }, 1, 0] },
            },
            settledCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$outstandingDebtPaise', 0] },
                      { $eq: ['$advanceCreditPaise', 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Transaction.aggregate([
        { $match: { ownerId, goodsGivenDate: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: '$goodsGivenDate' },
              month: { $month: '$goodsGivenDate' },
            },
            suppliedPaise: { $sum: '$totalAmountPaise' },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { ownerId, paymentDate: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            receivedPaise: { $sum: '$amountPaise' },
          },
        },
      ]),
      ClothPurchase.aggregate([
        { $match: { ownerId, purchaseDate: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: '$purchaseDate' },
              month: { $month: '$purchaseDate' },
            },
            purchasedPaise: { $sum: '$totalAmountPaise' },
          },
        },
      ]),
      Shopkeeper.find({ ownerId, outstandingDebtPaise: { $gt: 0 } })
        .sort({ outstandingDebtPaise: -1 })
        .limit(5)
        .select('name shopName phone outstandingDebtPaise lastSuppliedDate lastPaymentDate')
        .lean(),
      Shopkeeper.find({ ownerId, advanceCreditPaise: { $gt: 0 } })
        .sort({ advanceCreditPaise: -1 })
        .limit(5)
        .select('name shopName phone advanceCreditPaise lastPaymentDate')
        .lean(),
    ]);

    const monthMap = new Map();
    for (let i = 0; i < 6; i++) {
      const d = new Date(sixMonthsAgo.getFullYear(), sixMonthsAgo.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      monthMap.set(key, {
        monthKey: key,
        label,
        suppliedPaise: 0,
        receivedPaise: 0,
        purchasedPaise: 0,
      });
    }

    for (const row of monthlySalesAgg) {
      const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).suppliedPaise = row.suppliedPaise;
    }
    for (const row of monthlyPaymentsAgg) {
      const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).receivedPaise = row.receivedPaise;
    }
    for (const row of monthlyPurchasesAgg) {
      const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).purchasedPaise = row.purchasedPaise;
    }

    const sk = shopkeeperAgg[0] || {};

    res.json({
      success: true,
      data: {
        summary: {
          totalPurchaseAmountPaise: purchaseAgg[0]?.totalPurchaseAmountPaise || 0,
          totalGoodsSuppliedPaise: txnAgg[0]?.totalGoodsSuppliedPaise || 0,
          totalAmountReceivedPaise: paymentAgg[0]?.totalAmountReceivedPaise || 0,
          totalOutstandingDebtPaise: sk.totalOutstandingDebtPaise || 0,
          totalAdvanceCreditPaise: sk.totalAdvanceCreditPaise || 0,
          totalShopkeepers: sk.totalShopkeepers || 0,
        },
        outstandingOverview: {
          debtorCount: sk.debtorCount || 0,
          creditCount: sk.creditCount || 0,
          settledCount: sk.settledCount || 0,
          topDebtors,
          topCredits,
        },
        monthlySalesOverview: Array.from(monthMap.values()),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getRecentTransactions(req, res, next) {
  try {
    const ownerId = req.user._id;
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 6));

    const [recentTransactions, recentPayments] = await Promise.all([
      Transaction.find({ ownerId })
        .populate('shopkeeperId', 'name shopName phone')
        .sort({ goodsGivenDate: -1, createdAt: -1 })
        .limit(limit)
        .lean(),
      Payment.find({ ownerId })
        .populate('shopkeeperId', 'name shopName phone')
        .sort({ paymentDate: -1, createdAt: -1 })
        .limit(limit)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        recentTransactions,
        recentPayments,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboardStats,
  getRecentTransactions,
};
