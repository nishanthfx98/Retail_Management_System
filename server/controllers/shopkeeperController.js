const Shopkeeper = require('../models/Shopkeeper');
const Transaction = require('../models/Transaction');
const TransactionItem = require('../models/TransactionItem');
const Payment = require('../models/Payment');
const LedgerEntry = require('../models/LedgerEntry');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/apiError');
const { withDbTransaction, sessionOpt } = require('../utils/dbTransaction');
const { parsePagination, paginationMeta } = require('../utils/pagination');

async function listShopkeepers(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { search = '', balanceFilter = 'all' } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = { ownerId };
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { shopName: rx }, { phone: rx }, { address: rx }];
    }

    if (balanceFilter === 'debt') {
      filter.outstandingDebtPaise = { $gt: 0 };
    } else if (balanceFilter === 'credit') {
      filter.advanceCreditPaise = { $gt: 0 };
    } else if (balanceFilter === 'settled') {
      filter.outstandingDebtPaise = 0;
      filter.advanceCreditPaise = 0;
    }

    const [shopkeepers, total] = await Promise.all([
      Shopkeeper.find(filter)
        .sort({ outstandingDebtPaise: -1, name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Shopkeeper.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: shopkeepers,
      pagination: paginationMeta(total, page, limit),
    });
  } catch (err) {
    next(err);
  }
}

async function createShopkeeper(req, res, next) {
  try {
    const ownerId = req.user._id;
    const shopkeeper = await Shopkeeper.create({
      ownerId,
      ...req.body,
    });

    await AuditLog.create({
      ownerId,
      entityType: 'Shopkeeper',
      entityId: shopkeeper._id,
      action: 'CREATE',
      previousState: null,
      newState: { name: shopkeeper.name, shopName: shopkeeper.shopName, phone: shopkeeper.phone },
      note: `Added shopkeeper ${shopkeeper.name} (${shopkeeper.shopName})`,
    });

    res.status(201).json({
      success: true,
      data: shopkeeper,
    });
  } catch (err) {
    next(err);
  }
}

async function updateShopkeeper(req, res, next) {
  try {
    const ownerId = req.user._id;
    const existing = await Shopkeeper.findOne({ _id: req.params.id, ownerId });
    if (!existing) {
      throw new ApiError(404, 'Shopkeeper not found');
    }

    const prevSnapshot = {
      name: existing.name,
      shopName: existing.shopName,
      phone: existing.phone,
      address: existing.address,
      notes: existing.notes,
    };

    existing.name = req.body.name;
    existing.shopName = req.body.shopName;
    existing.phone = req.body.phone;
    existing.address = req.body.address || '';
    existing.notes = req.body.notes || '';
    await existing.save();

    await AuditLog.create({
      ownerId,
      entityType: 'Shopkeeper',
      entityId: existing._id,
      action: 'UPDATE',
      previousState: prevSnapshot,
      newState: {
        name: existing.name,
        shopName: existing.shopName,
        phone: existing.phone,
        address: existing.address,
        notes: existing.notes,
      },
      note: `Updated shopkeeper ${existing.name}`,
    });

    res.json({
      success: true,
      data: existing,
    });
  } catch (err) {
    next(err);
  }
}

async function getShopkeeperById(req, res, next) {
  try {
    const ownerId = req.user._id;
    const shopkeeper = await Shopkeeper.findOne({ _id: req.params.id, ownerId }).lean();
    if (!shopkeeper) {
      throw new ApiError(404, 'Shopkeeper not found');
    }

    const [recentTransactions, recentPayments] = await Promise.all([
      Transaction.find({ ownerId, shopkeeperId: shopkeeper._id })
        .sort({ goodsGivenDate: -1, createdAt: -1 })
        .limit(20)
        .lean(),
      Payment.find({ ownerId, shopkeeperId: shopkeeper._id })
        .sort({ paymentDate: -1, createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        shopkeeper,
        transactions: recentTransactions,
        payments: recentPayments,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteShopkeeper(req, res, next) {
  try {
    const ownerId = req.user._id;
    const force = req.query.force === 'true';

    const result = await withDbTransaction(async (session) => {
      const shopkeeper = await Shopkeeper.findOne({ _id: req.params.id, ownerId }).session(session);
      if (!shopkeeper) {
        throw new ApiError(404, 'Shopkeeper not found');
      }

      const [txnCount, payCount] = await Promise.all([
        Transaction.countDocuments({ ownerId, shopkeeperId: shopkeeper._id }).session(session),
        Payment.countDocuments({ ownerId, shopkeeperId: shopkeeper._id }).session(session),
      ]);

      if ((txnCount > 0 || payCount > 0) && !force) {
        throw new ApiError(
          409,
          `Cannot delete shopkeeper with ${txnCount} transaction(s) and ${payCount} payment(s). Delete their records first or pass ?force=true.`
        );
      }

      const prevSnapshot = shopkeeper.toObject();

      if (force) {
        const txnIds = await Transaction.find({ ownerId, shopkeeperId: shopkeeper._id })
          .select('_id')
          .session(session)
          .lean();
        const idList = txnIds.map((t) => t._id);
        if (idList.length > 0) {
          await TransactionItem.deleteMany({ ownerId, transactionId: { $in: idList } }, sessionOpt(session));
        }
        await LedgerEntry.deleteMany({ ownerId, shopkeeperId: shopkeeper._id }, sessionOpt(session));
        await Payment.deleteMany({ ownerId, shopkeeperId: shopkeeper._id }, sessionOpt(session));
        await Transaction.deleteMany({ ownerId, shopkeeperId: shopkeeper._id }, sessionOpt(session));
      }

      await Shopkeeper.deleteOne({ _id: shopkeeper._id, ownerId }, sessionOpt(session));

      await AuditLog.create(
        [
          {
            ownerId,
            entityType: 'Shopkeeper',
            entityId: shopkeeper._id,
            action: 'DELETE',
            previousState: prevSnapshot,
            newState: null,
            note: force
              ? `Force-deleted shopkeeper ${shopkeeper.name} with ${txnCount} transactions and ${payCount} payments`
              : `Deleted shopkeeper ${shopkeeper.name}`,
          },
        ],
        sessionOpt(session)
      );

      return { deletedShopkeeperId: shopkeeper._id };
    });

    res.json({
      success: true,
      message: 'Shopkeeper deleted successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listShopkeepers,
  createShopkeeper,
  updateShopkeeper,
  getShopkeeperById,
  deleteShopkeeper,
};
