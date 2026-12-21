const Shopkeeper = require('../models/Shopkeeper');
const LedgerEntry = require('../models/LedgerEntry');
const ApiError = require('../utils/apiError');

async function getShopkeeperLedger(req, res, next) {
  try {
    const ownerId = req.user._id;
    const { shopkeeperId } = req.params;
    const { startDate = '', endDate = '' } = req.query;

    const shopkeeper = await Shopkeeper.findOne({ _id: shopkeeperId, ownerId }).lean();
    if (!shopkeeper) {
      throw new ApiError(404, 'Shopkeeper not found');
    }

    const baseFilter = { ownerId, shopkeeperId: shopkeeper._id };
    const dateFilter = { ...baseFilter };

    if (startDate || endDate) {
      dateFilter.entryDate = {};
      if (startDate) dateFilter.entryDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.entryDate.$lte = end;
      }
    }

    let openingBalancePaise = 0;
    if (startDate) {
      const priorEntry = await LedgerEntry.findOne({
        ...baseFilter,
        entryDate: { $lt: new Date(startDate) },
      })
        .sort({ entryDate: -1, createdAt: -1, _id: -1 })
        .select('runningBalancePaise')
        .lean();
      openingBalancePaise = priorEntry ? priorEntry.runningBalancePaise : 0;
    }

    const entries = await LedgerEntry.find(dateFilter)
      .sort({ entryDate: 1, createdAt: 1, _id: 1 })
      .lean();

    const periodDebitPaise = entries.reduce((sum, e) => sum + (e.debitPaise || 0), 0);
    const periodCreditPaise = entries.reduce((sum, e) => sum + (e.creditPaise || 0), 0);
    const closingBalancePaise =
      entries.length > 0 ? entries[entries.length - 1].runningBalancePaise : openingBalancePaise;

    res.json({
      success: true,
      data: {
        shopkeeper,
        openingBalancePaise,
        periodDebitPaise,
        periodCreditPaise,
        closingBalancePaise,
        entries,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getShopkeeperLedger };
