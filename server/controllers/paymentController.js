const Payment = require('../models/Payment');
const Shopkeeper = require('../models/Shopkeeper');
const ApiError = require('../utils/apiError');
const { withDbTransaction } = require('../utils/dbTransaction');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const {
  recordShopkeeperPayment,
  deleteShopkeeperPayment,
} = require('../services/financeService');

async function listPayments(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { shopkeeperId = '', paymentMethod = '', search = '', startDate = '', endDate = '' } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = { ownerId };
    if (shopkeeperId) filter.shopkeeperId = shopkeeperId;
    if (paymentMethod && paymentMethod !== 'All') filter.paymentMethod = paymentMethod;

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
        { paymentCode: rx },
        { referenceNumber: rx },
        { notes: rx },
        ...(ids.length ? [{ shopkeeperId: { $in: ids } }] : []),
      ];
    }

    if (startDate || endDate) {
      filter.paymentDate = {};
      if (startDate) filter.paymentDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = end;
      }
    }

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate('shopkeeperId', 'name shopName phone')
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: payments,
      pagination: paginationMeta(total, page, limit),
    });
  } catch (err) {
    next(err);
  }
}

async function createPayment(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction((session) =>
      recordShopkeeperPayment({ ownerId, ...req.body }, session)
    );

    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getPaymentById(req, res, next) {
  try {
    const ownerId = req.user._id;
    const payment = await Payment.findOne({ _id: req.params.id, ownerId })
      .populate('shopkeeperId', 'name shopName phone')
      .lean();
    if (!payment) {
      throw new ApiError(404, 'Payment not found');
    }
    res.json({
      success: true,
      data: payment,
    });
  } catch (err) {
    next(err);
  }
}

async function deletePayment(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction((session) =>
      deleteShopkeeperPayment({ ownerId, paymentId: req.params.id }, session)
    );

    res.json({
      success: true,
      message: 'Payment deleted successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPayments,
  createPayment,
  getPaymentById,
  deletePayment,
};
