const Transaction = require('../models/Transaction');
const TransactionItem = require('../models/TransactionItem');
const Shopkeeper = require('../models/Shopkeeper');
const ApiError = require('../utils/apiError');
const { withDbTransaction } = require('../utils/dbTransaction');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const {
  createGoodsTransaction,
  updateGoodsTransaction,
  deleteGoodsTransaction,
} = require('../services/financeService');

async function listTransactions(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { shopkeeperId = '', status = '', search = '', startDate = '', endDate = '' } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = { ownerId };
    if (shopkeeperId) filter.shopkeeperId = shopkeeperId;
    if (status && status !== 'all') filter.status = status;

    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matchingShopkeepers = await Shopkeeper.find({
        ownerId,
        $or: [{ name: rx }, { shopName: rx }],
      })
        .select('_id')
        .lean();
      const ids = matchingShopkeepers.map((s) => s._id);
      filter.$or = [
        { transactionCode: rx },
        { itemsSummary: rx },
        ...(ids.length ? [{ shopkeeperId: { $in: ids } }] : []),
      ];
    }

    if (startDate || endDate) {
      filter.goodsGivenDate = {};
      if (startDate) filter.goodsGivenDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.goodsGivenDate.$lte = end;
      }
    }

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .populate('shopkeeperId', 'name shopName phone')
        .sort({ goodsGivenDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Transaction.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: transactions,
      pagination: paginationMeta(total, page, limit),
    });
  } catch (err) {
    next(err);
  }
}

async function createTransaction(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction((session) =>
      createGoodsTransaction({ ownerId, ...req.body }, session)
    );

    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function updateTransaction(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction((session) =>
      updateGoodsTransaction(
        {
          ownerId,
          transactionId: req.params.id,
          ...req.body,
        },
        session
      )
    );

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getTransactionById(req, res, next) {
  try {
    const ownerId = req.user._id;
    const transaction = await Transaction.findOne({ _id: req.params.id, ownerId })
      .populate('shopkeeperId', 'name shopName phone address outstandingDebtPaise advanceCreditPaise')
      .lean();

    if (!transaction) {
      throw new ApiError(404, 'Transaction not found');
    }

    const items = await TransactionItem.find({ transactionId: transaction._id, ownerId }).lean();

    res.json({
      success: true,
      data: {
        ...transaction,
        items,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteTransaction(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction((session) =>
      deleteGoodsTransaction({ ownerId, transactionId: req.params.id }, session)
    );

    res.json({
      success: true,
      message: 'Transaction deleted successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTransactions,
  createTransaction,
  updateTransaction,
  getTransactionById,
  deleteTransaction,
};
