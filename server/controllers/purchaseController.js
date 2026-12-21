const ClothPurchase = require('../models/ClothPurchase');
const TransactionItem = require('../models/TransactionItem');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/apiError');
const { withDbTransaction, sessionOpt } = require('../utils/dbTransaction');
const { calcLineTotalPaise } = require('../utils/money');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const PRESET_LOCATIONS = ['Bangalore', 'Chennai', 'Coimbatore', 'Tiruppur'];

async function listPurchases(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { search = '', location = '', startDate = '', endDate = '' } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = { ownerId };
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ clothName: rx }, { supplierName: rx }, { category: rx }, { purchaseLocation: rx }];
    }

    if (location.trim() && location !== 'All') {
      if (location === 'Other') {
        filter.locationPreset = 'Other';
      } else {
        filter.purchaseLocation = new RegExp(`^${location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      }
    }

    if (startDate || endDate) {
      filter.purchaseDate = {};
      if (startDate) filter.purchaseDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.purchaseDate.$lte = end;
      }
    }

    const [purchases, total] = await Promise.all([
      ClothPurchase.find(filter)
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ClothPurchase.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: purchases,
      pagination: paginationMeta(total, page, limit),
    });
  } catch (err) {
    next(err);
  }
}

async function createPurchase(req, res, next) {
  try {
    const ownerId = req.user._id;
    const {
      clothName,
      category,
      supplierName,
      purchaseLocation,
      locationPreset,
      purchaseDate,
      quantity,
      unit,
      pricePerUnitPaise,
      notes,
    } = req.body;

    const totalAmountPaise = calcLineTotalPaise(quantity, pricePerUnitPaise);
    const resolvedPreset =
      locationPreset ||
      (PRESET_LOCATIONS.includes(purchaseLocation) ? purchaseLocation : 'Other');

    const purchase = await ClothPurchase.create({
      ownerId,
      clothName,
      category,
      supplierName,
      purchaseLocation,
      locationPreset: resolvedPreset,
      purchaseDate,
      quantity,
      unit,
      pricePerUnitPaise,
      totalAmountPaise,
      notes,
    });

    await AuditLog.create({
      ownerId,
      entityType: 'ClothPurchase',
      entityId: purchase._id,
      action: 'CREATE',
      previousState: null,
      newState: {
        clothName,
        purchaseLocation,
        quantity,
        totalAmountPaise,
      },
      note: `Recorded cloth purchase: ${clothName} from ${purchaseLocation}`,
    });

    res.status(201).json({
      success: true,
      data: purchase,
    });
  } catch (err) {
    next(err);
  }
}

async function updatePurchase(req, res, next) {
  try {
    const ownerId = req.user._id;
    const existing = await ClothPurchase.findOne({ _id: req.params.id, ownerId });
    if (!existing) {
      throw new ApiError(404, 'Cloth purchase record not found');
    }

    const prevSnapshot = existing.toObject();
    const {
      clothName,
      category,
      supplierName,
      purchaseLocation,
      locationPreset,
      purchaseDate,
      quantity,
      unit,
      pricePerUnitPaise,
      notes,
    } = req.body;

    const totalAmountPaise = calcLineTotalPaise(quantity, pricePerUnitPaise);
    const resolvedPreset =
      locationPreset ||
      (PRESET_LOCATIONS.includes(purchaseLocation) ? purchaseLocation : 'Other');

    existing.clothName = clothName;
    existing.category = category;
    existing.supplierName = supplierName;
    existing.purchaseLocation = purchaseLocation;
    existing.locationPreset = resolvedPreset;
    existing.purchaseDate = purchaseDate;
    existing.quantity = quantity;
    existing.unit = unit;
    existing.pricePerUnitPaise = pricePerUnitPaise;
    existing.totalAmountPaise = totalAmountPaise;
    existing.notes = notes || '';
    await existing.save();

    await AuditLog.create({
      ownerId,
      entityType: 'ClothPurchase',
      entityId: existing._id,
      action: 'UPDATE',
      previousState: {
        clothName: prevSnapshot.clothName,
        quantity: prevSnapshot.quantity,
        totalAmountPaise: prevSnapshot.totalAmountPaise,
      },
      newState: {
        clothName,
        quantity,
        totalAmountPaise,
      },
      note: `Updated cloth purchase: ${clothName}`,
    });

    res.json({
      success: true,
      data: existing,
    });
  } catch (err) {
    next(err);
  }
}

async function getPurchaseById(req, res, next) {
  try {
    const ownerId = req.user._id;
    const purchase = await ClothPurchase.findOne({ _id: req.params.id, ownerId }).lean();
    if (!purchase) {
      throw new ApiError(404, 'Cloth purchase record not found');
    }
    res.json({
      success: true,
      data: purchase,
    });
  } catch (err) {
    next(err);
  }
}

async function deletePurchase(req, res, next) {
  try {
    const ownerId = req.user._id;
    const result = await withDbTransaction(async (session) => {
      const existing = await ClothPurchase.findOne({ _id: req.params.id, ownerId }).session(session);
      if (!existing) {
        throw new ApiError(404, 'Cloth purchase record not found');
      }

      const prevSnapshot = existing.toObject();

      // Detach any TransactionItems that referenced this cloth purchase without altering transaction records
      await TransactionItem.updateMany(
        { ownerId, clothPurchaseId: existing._id },
        { $set: { clothPurchaseId: null } },
        sessionOpt(session)
      );

      await ClothPurchase.deleteOne({ _id: existing._id, ownerId }, sessionOpt(session));

      await AuditLog.create(
        [
          {
            ownerId,
            entityType: 'ClothPurchase',
            entityId: existing._id,
            action: 'DELETE',
            previousState: prevSnapshot,
            newState: null,
            note: `Deleted cloth purchase: ${existing.clothName} (${existing.purchaseLocation})`,
          },
        ],
        sessionOpt(session)
      );

      return { deletedPurchaseId: existing._id };
    });

    res.json({
      success: true,
      message: 'Cloth purchase deleted successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPurchases,
  createPurchase,
  updatePurchase,
  getPurchaseById,
  deletePurchase,
};
