const mongoose = require('mongoose');
const Shopkeeper = require('../models/Shopkeeper');
const Transaction = require('../models/Transaction');
const TransactionItem = require('../models/TransactionItem');
const Payment = require('../models/Payment');
const LedgerEntry = require('../models/LedgerEntry');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/apiError');
const { sessionOpt } = require('../utils/dbTransaction');
const { generateReferenceCode } = require('../utils/codeGenerator');
const { calcLineTotalPaise } = require('../utils/money');

function computeTransactionStatus(totalAmountPaise, paidAmountPaise) {
  if (paidAmountPaise >= totalAmountPaise) return 'settled';
  if (paidAmountPaise > 0) return 'partial';
  return 'pending';
}

/**
 * Recomputes runningBalancePaise across all ledger entries for a shopkeeper
 * in chronological order (entryDate ASC, createdAt ASC).
 */
async function recomputeLedgerRunningBalances(ownerId, shopkeeperId, session = null) {
  const entries = await LedgerEntry.find({ ownerId, shopkeeperId })
    .sort({ entryDate: 1, createdAt: 1, _id: 1 })
    .session(session);

  let running = 0;
  const bulkOps = [];
  for (const entry of entries) {
    running += (entry.debitPaise || 0) - (entry.creditPaise || 0);
    if (entry.runningBalancePaise !== running) {
      bulkOps.push({
        updateOne: {
          filter: { _id: entry._id },
          update: { $set: { runningBalancePaise: running } },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await LedgerEntry.bulkWrite(bulkOps, sessionOpt(session));
  }

  return running;
}

/**
 * Synchronizes a shopkeeper's aggregate financial fields from authoritative records.
 * Invariant:
 *   outstandingDebtPaise = sum(Transaction.outstandingBalancePaise)
 *   netBalance = totalSuppliedPaise - totalReceivedPaise
 *   advanceCreditPaise = Math.max(0, outstandingDebtPaise - netBalance)
 */
async function syncShopkeeperSummary(ownerId, shopkeeperId, session = null) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const shopkeeperObjId = new mongoose.Types.ObjectId(shopkeeperId);

  const [txnAgg] = await Transaction.aggregate([
    { $match: { ownerId: ownerObjId, shopkeeperId: shopkeeperObjId } },
    {
      $group: {
        _id: null,
        totalSuppliedPaise: { $sum: '$totalAmountPaise' },
        outstandingDebtPaise: { $sum: '$outstandingBalancePaise' },
        lastSuppliedDate: { $max: '$goodsGivenDate' },
      },
    },
  ]).session(session);

  const [payAgg] = await Payment.aggregate([
    { $match: { ownerId: ownerObjId, shopkeeperId: shopkeeperObjId } },
    {
      $group: {
        _id: null,
        totalReceivedPaise: { $sum: '$amountPaise' },
        lastPaymentDate: { $max: '$paymentDate' },
      },
    },
  ]).session(session);

  const totalSuppliedPaise = txnAgg?.totalSuppliedPaise || 0;
  const outstandingDebtPaise = txnAgg?.outstandingDebtPaise || 0;
  const totalReceivedPaise = payAgg?.totalReceivedPaise || 0;
  const lastSuppliedDate = txnAgg?.lastSuppliedDate || null;
  const lastPaymentDate = payAgg?.lastPaymentDate || null;

  const netBalance = totalSuppliedPaise - totalReceivedPaise;
  const advanceCreditPaise = Math.max(0, outstandingDebtPaise - netBalance);

  const updated = await Shopkeeper.findOneAndUpdate(
    { _id: shopkeeperObjId, ownerId: ownerObjId },
    {
      $set: {
        totalSuppliedPaise,
        totalReceivedPaise,
        outstandingDebtPaise,
        advanceCreditPaise,
        lastSuppliedDate,
        lastPaymentDate,
      },
    },
    { returnDocument: 'after', ...sessionOpt(session) }
  );

  await recomputeLedgerRunningBalances(ownerId, shopkeeperId, session);

  return updated;
}

/**
 * Creates a Goods Given transaction with multiple items, optional advance credit
 * auto-adjustment, optional initial payment, ledger entries, and audit trail.
 */
async function createGoodsTransaction({
  ownerId,
  shopkeeperId,
  items,
  goodsGivenDate,
  dueDate = null,
  initialPaymentPaise = 0,
  paymentMethod = 'Cash',
  referenceNumber = '',
  applyAvailableAdvance = true,
  notes = '',
}, session = null) {
  const shopkeeper = await Shopkeeper.findOne({ _id: shopkeeperId, ownerId }).session(session);
  if (!shopkeeper) {
    throw new ApiError(404, 'Shopkeeper not found');
  }

  const normalizedItems = items.map((item) => {
    const totalPaise = calcLineTotalPaise(item.quantity, item.pricePerUnitPaise);
    return {
      ownerId,
      clothPurchaseId: item.clothPurchaseId || null,
      clothName: item.clothName.trim(),
      category: (item.category || 'General').trim(),
      quantity: Number(item.quantity),
      unit: (item.unit || 'pieces').trim(),
      pricePerUnitPaise: item.pricePerUnitPaise,
      totalPaise,
    };
  });

  const totalAmountPaise = normalizedItems.reduce((sum, i) => sum + i.totalPaise, 0);
  if (totalAmountPaise <= 0) {
    throw new ApiError(400, 'Total transaction amount must be greater than zero');
  }

  const itemsSummary = normalizedItems
    .slice(0, 3)
    .map((i) => `${i.clothName} (${i.quantity} ${i.unit})`)
    .join(', ') + (normalizedItems.length > 3 ? ` +${normalizedItems.length - 3} more` : '');

  let advanceAppliedPaise = 0;
  if (applyAvailableAdvance && shopkeeper.advanceCreditPaise > 0) {
    advanceAppliedPaise = Math.min(shopkeeper.advanceCreditPaise, totalAmountPaise);
  }

  const remainingAfterAdvance = totalAmountPaise - advanceAppliedPaise;
  const allocatedInitialPaise = Math.min(initialPaymentPaise, remainingAfterAdvance);
  const excessInitialAdvancePaise = Math.max(0, initialPaymentPaise - remainingAfterAdvance);

  const paidAmountPaise = advanceAppliedPaise + allocatedInitialPaise;
  const outstandingBalancePaise = totalAmountPaise - paidAmountPaise;
  const status = computeTransactionStatus(totalAmountPaise, paidAmountPaise);
  const transactionCode = generateReferenceCode('TXN', goodsGivenDate);

  const [transaction] = await Transaction.create(
    [
      {
        ownerId,
        transactionCode,
        shopkeeperId,
        itemsSummary,
        itemsCount: normalizedItems.length,
        totalAmountPaise,
        initialPaymentPaise,
        advanceAppliedPaise,
        paidAmountPaise,
        outstandingBalancePaise,
        status,
        goodsGivenDate,
        dueDate: dueDate || null,
        notes,
      },
    ],
    sessionOpt(session)
  );

  const itemDocs = normalizedItems.map((item) => ({
    ...item,
    transactionId: transaction._id,
  }));
  await TransactionItem.insertMany(itemDocs, sessionOpt(session));

  await LedgerEntry.create(
    [
      {
        ownerId,
        shopkeeperId,
        entryDate: goodsGivenDate,
        entryType: 'goods_supplied',
        referenceType: 'Transaction',
        referenceId: transaction._id,
        referenceCode: transactionCode,
        description: `Goods supplied (${transactionCode}): ${itemsSummary}`,
        debitPaise: totalAmountPaise,
        creditPaise: 0,
        runningBalancePaise: 0,
      },
    ],
    sessionOpt(session)
  );

  if (initialPaymentPaise > 0) {
    const paymentCode = generateReferenceCode('PAY', goodsGivenDate);
    const allocations =
      allocatedInitialPaise > 0
        ? [
            {
              transactionId: transaction._id,
              transactionCode,
              amountPaise: allocatedInitialPaise,
            },
          ]
        : [];

    const [payment] = await Payment.create(
      [
        {
          ownerId,
          paymentCode,
          shopkeeperId,
          amountPaise: initialPaymentPaise,
          allocations,
          advanceAmountPaise: excessInitialAdvancePaise,
          paymentDate: goodsGivenDate,
          paymentMethod,
          referenceNumber,
          notes: notes ? `Initial payment on ${transactionCode} - ${notes}` : `Initial payment on ${transactionCode}`,
          isInitialPayment: true,
        },
      ],
      sessionOpt(session)
    );

    await LedgerEntry.create(
      [
        {
          ownerId,
          shopkeeperId,
          entryDate: goodsGivenDate,
          entryType: 'payment_received',
          referenceType: 'Payment',
          referenceId: payment._id,
          referenceCode: paymentCode,
          description:
            excessInitialAdvancePaise > 0
              ? `Payment received (${paymentMethod}, incl. advance) for ${transactionCode}`
              : `Initial payment received (${paymentMethod}) for ${transactionCode}`,
          debitPaise: 0,
          creditPaise: initialPaymentPaise,
          runningBalancePaise: 0,
        },
      ],
      sessionOpt(session)
    );
  }

  await AuditLog.create(
    [
      {
        ownerId,
        entityType: 'Transaction',
        entityId: transaction._id,
        action: 'CREATE',
        previousState: null,
        newState: {
          transactionCode,
          totalAmountPaise,
          advanceAppliedPaise,
          initialPaymentPaise,
          outstandingBalancePaise,
        },
        note: `Created goods supplied transaction ${transactionCode}`,
      },
    ],
    sessionOpt(session)
  );

  const updatedShopkeeper = await syncShopkeeperSummary(ownerId, shopkeeperId, session);
  const savedItems = await TransactionItem.find({ transactionId: transaction._id }).session(session).lean();

  return {
    transaction,
    items: savedItems,
    shopkeeper: updatedShopkeeper,
  };
}

/**
 * Updates an existing Goods Given transaction (items, dates, notes).
 * Adjusts balances accurately and records an audit log entry.
 */
async function updateGoodsTransaction({
  ownerId,
  transactionId,
  items,
  goodsGivenDate,
  dueDate = null,
  notes = '',
}, session = null) {
  const existing = await Transaction.findOne({ _id: transactionId, ownerId }).session(session);
  if (!existing) {
    throw new ApiError(404, 'Transaction not found');
  }

  const prevSnapshot = existing.toObject();

  const normalizedItems = items.map((item) => {
    const totalPaise = calcLineTotalPaise(item.quantity, item.pricePerUnitPaise);
    return {
      ownerId,
      transactionId: existing._id,
      clothPurchaseId: item.clothPurchaseId || null,
      clothName: item.clothName.trim(),
      category: (item.category || 'General').trim(),
      quantity: Number(item.quantity),
      unit: (item.unit || 'pieces').trim(),
      pricePerUnitPaise: item.pricePerUnitPaise,
      totalPaise,
    };
  });

  const newTotalPaise = normalizedItems.reduce((sum, i) => sum + i.totalPaise, 0);
  if (newTotalPaise <= 0) {
    throw new ApiError(400, 'Total transaction amount must be greater than zero');
  }

  const itemsSummary = normalizedItems
    .slice(0, 3)
    .map((i) => `${i.clothName} (${i.quantity} ${i.unit})`)
    .join(', ') + (normalizedItems.length > 3 ? ` +${normalizedItems.length - 3} more` : '');

  // If payments already allocated exceed the new reduced total, cap paidAmountPaise at newTotalPaise.
  // Because syncShopkeeperSummary calculates advanceCreditPaise from (outstandingDebt - (totalSupplied - totalReceived)),
  // any over-paid difference automatically reflects in advanceCreditPaise without losing payment history.
  const newPaidPaise = Math.min(existing.paidAmountPaise, newTotalPaise);
  const newOutstandingPaise = newTotalPaise - newPaidPaise;
  const newStatus = computeTransactionStatus(newTotalPaise, newPaidPaise);

  existing.itemsSummary = itemsSummary;
  existing.itemsCount = normalizedItems.length;
  existing.totalAmountPaise = newTotalPaise;
  existing.paidAmountPaise = newPaidPaise;
  existing.outstandingBalancePaise = newOutstandingPaise;
  existing.status = newStatus;
  existing.goodsGivenDate = goodsGivenDate;
  existing.dueDate = dueDate || null;
  existing.notes = notes;
  await existing.save(sessionOpt(session));

  await TransactionItem.deleteMany({ transactionId: existing._id, ownerId }, sessionOpt(session));
  await TransactionItem.insertMany(normalizedItems, sessionOpt(session));

  await LedgerEntry.findOneAndUpdate(
    {
      ownerId,
      referenceType: 'Transaction',
      referenceId: existing._id,
      entryType: 'goods_supplied',
    },
    {
      $set: {
        entryDate: goodsGivenDate,
        debitPaise: newTotalPaise,
        description: `Goods supplied (${existing.transactionCode}): ${itemsSummary}`,
      },
    },
    sessionOpt(session)
  );

  await AuditLog.create(
    [
      {
        ownerId,
        entityType: 'Transaction',
        entityId: existing._id,
        action: 'UPDATE',
        previousState: {
          totalAmountPaise: prevSnapshot.totalAmountPaise,
          outstandingBalancePaise: prevSnapshot.outstandingBalancePaise,
          goodsGivenDate: prevSnapshot.goodsGivenDate,
        },
        newState: {
          totalAmountPaise: newTotalPaise,
          outstandingBalancePaise: newOutstandingPaise,
          goodsGivenDate,
        },
        note: `Updated transaction ${existing.transactionCode}`,
      },
    ],
    sessionOpt(session)
  );

  const updatedShopkeeper = await syncShopkeeperSummary(ownerId, existing.shopkeeperId, session);
  const savedItems = await TransactionItem.find({ transactionId: existing._id }).session(session).lean();

  return {
    transaction: existing,
    items: savedItems,
    shopkeeper: updatedShopkeeper,
  };
}

/**
 * Records a payment with support for:
 * - Single transaction allocation
 * - Multi-transaction explicit allocations
 * - Auto-allocation (oldest unpaid transactions first, excess -> advance credit)
 * - Pure advance credit (no transaction allocation)
 */
async function recordShopkeeperPayment({
  ownerId,
  shopkeeperId,
  amountPaise,
  paymentDate,
  paymentMethod = 'Cash',
  referenceNumber = '',
  notes = '',
  allocationMode = 'auto', // 'auto' | 'manual' | 'advance'
  relatedTransactionId = null,
  allocations = [],
}, session = null) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero');
  }

  const shopkeeper = await Shopkeeper.findOne({ _id: shopkeeperId, ownerId }).session(session);
  if (!shopkeeper) {
    throw new ApiError(404, 'Shopkeeper not found');
  }

  let remainingToAllocate = amountPaise;
  const appliedAllocations = [];

  if (allocationMode === 'advance') {
    // Entire payment stays as unallocated advance credit
  } else if (relatedTransactionId) {
    const txn = await Transaction.findOne({
      _id: relatedTransactionId,
      ownerId,
      shopkeeperId,
    }).session(session);

    if (!txn) {
      throw new ApiError(404, 'Related transaction not found for this shopkeeper');
    }

    const applyAmt = Math.min(remainingToAllocate, txn.outstandingBalancePaise);
    if (applyAmt > 0) {
      txn.paidAmountPaise += applyAmt;
      txn.outstandingBalancePaise -= applyAmt;
      txn.status = computeTransactionStatus(txn.totalAmountPaise, txn.paidAmountPaise);
      await txn.save(sessionOpt(session));

      appliedAllocations.push({
        transactionId: txn._id,
        transactionCode: txn.transactionCode,
        amountPaise: applyAmt,
      });
      remainingToAllocate -= applyAmt;
    }

    // If user paid more than this single transaction, auto-allocate remainder to other open transactions
    if (remainingToAllocate > 0 && allocationMode === 'auto') {
      const otherTxns = await Transaction.find({
        ownerId,
        shopkeeperId,
        _id: { $ne: txn._id },
        outstandingBalancePaise: { $gt: 0 },
      })
        .sort({ goodsGivenDate: 1, createdAt: 1 })
        .session(session);

      for (const other of otherTxns) {
        if (remainingToAllocate <= 0) break;
        const applyOther = Math.min(remainingToAllocate, other.outstandingBalancePaise);
        if (applyOther > 0) {
          other.paidAmountPaise += applyOther;
          other.outstandingBalancePaise -= applyOther;
          other.status = computeTransactionStatus(other.totalAmountPaise, other.paidAmountPaise);
          await other.save(sessionOpt(session));

          appliedAllocations.push({
            transactionId: other._id,
            transactionCode: other.transactionCode,
            amountPaise: applyOther,
          });
          remainingToAllocate -= applyOther;
        }
      }
    }
  } else if (allocationMode === 'manual' && Array.isArray(allocations) && allocations.length > 0) {
    const requestedSum = allocations.reduce((s, a) => s + a.amountPaise, 0);
    if (requestedSum > amountPaise) {
      throw new ApiError(400, 'Sum of allocated amounts cannot exceed total payment amount');
    }

    for (const alloc of allocations) {
      if (alloc.amountPaise <= 0) continue;
      const txn = await Transaction.findOne({
        _id: alloc.transactionId,
        ownerId,
        shopkeeperId,
      }).session(session);

      if (!txn) {
        throw new ApiError(404, 'Allocated transaction not found for this shopkeeper');
      }
      if (alloc.amountPaise > txn.outstandingBalancePaise) {
        throw new ApiError(
          400,
          `Allocation for ${txn.transactionCode} exceeds its outstanding balance`
        );
      }

      txn.paidAmountPaise += alloc.amountPaise;
      txn.outstandingBalancePaise -= alloc.amountPaise;
      txn.status = computeTransactionStatus(txn.totalAmountPaise, txn.paidAmountPaise);
      await txn.save(sessionOpt(session));

      appliedAllocations.push({
        transactionId: txn._id,
        transactionCode: txn.transactionCode,
        amountPaise: alloc.amountPaise,
      });
      remainingToAllocate -= alloc.amountPaise;
    }
  } else {
    // Default 'auto': settle oldest unpaid transactions first
    const openTxns = await Transaction.find({
      ownerId,
      shopkeeperId,
      outstandingBalancePaise: { $gt: 0 },
    })
      .sort({ goodsGivenDate: 1, createdAt: 1 })
      .session(session);

    for (const txn of openTxns) {
      if (remainingToAllocate <= 0) break;
      const applyAmt = Math.min(remainingToAllocate, txn.outstandingBalancePaise);
      if (applyAmt > 0) {
        txn.paidAmountPaise += applyAmt;
        txn.outstandingBalancePaise -= applyAmt;
        txn.status = computeTransactionStatus(txn.totalAmountPaise, txn.paidAmountPaise);
        await txn.save(sessionOpt(session));

        appliedAllocations.push({
          transactionId: txn._id,
          transactionCode: txn.transactionCode,
          amountPaise: applyAmt,
        });
        remainingToAllocate -= applyAmt;
      }
    }
  }

  const advanceAmountPaise = remainingToAllocate;
  const paymentCode = generateReferenceCode('PAY', paymentDate);

  const [payment] = await Payment.create(
    [
      {
        ownerId,
        paymentCode,
        shopkeeperId,
        amountPaise,
        allocations: appliedAllocations,
        advanceAmountPaise,
        paymentDate,
        paymentMethod,
        referenceNumber,
        notes,
        isInitialPayment: false,
      },
    ],
    sessionOpt(session)
  );

  let description = `Payment received (${paymentMethod})`;
  if (appliedAllocations.length > 0 && advanceAmountPaise > 0) {
    description = `Payment received (${paymentMethod}) for ${appliedAllocations
      .map((a) => a.transactionCode)
      .join(', ')} + Advance`;
  } else if (appliedAllocations.length > 0) {
    description = `Payment received (${paymentMethod}) for ${appliedAllocations
      .map((a) => a.transactionCode)
      .join(', ')}`;
  } else if (advanceAmountPaise > 0) {
    description = `Advance payment received (${paymentMethod})`;
  }

  if (referenceNumber) {
    description += ` [Ref: ${referenceNumber}]`;
  }

  await LedgerEntry.create(
    [
      {
        ownerId,
        shopkeeperId,
        entryDate: paymentDate,
        entryType: 'payment_received',
        referenceType: 'Payment',
        referenceId: payment._id,
        referenceCode: paymentCode,
        description,
        debitPaise: 0,
        creditPaise: amountPaise,
        runningBalancePaise: 0,
      },
    ],
    sessionOpt(session)
  );

  await AuditLog.create(
    [
      {
        ownerId,
        entityType: 'Payment',
        entityId: payment._id,
        action: 'CREATE',
        previousState: null,
        newState: {
          paymentCode,
          amountPaise,
          allocations: appliedAllocations,
          advanceAmountPaise,
          paymentDate,
        },
        note: `Recorded payment ${paymentCode}`,
      },
    ],
    sessionOpt(session)
  );

  const updatedShopkeeper = await syncShopkeeperSummary(ownerId, shopkeeperId, session);

  return {
    payment,
    shopkeeper: updatedShopkeeper,
  };
}

/**
 * Deletes a Goods Given transaction, removes its items & ledger entry,
 * removes any initial payment created inline with it, unallocates standalone
 * payments back into advance credit, logs an AuditLog, and syncs shopkeeper balances.
 */
async function deleteGoodsTransaction({ ownerId, transactionId }, session = null) {
  const existing = await Transaction.findOne({ _id: transactionId, ownerId }).session(session);
  if (!existing) {
    throw new ApiError(404, 'Transaction not found');
  }

  const prevSnapshot = existing.toObject();
  const shopkeeperId = existing.shopkeeperId;

  // Handle payments referencing this transaction
  const linkedPayments = await Payment.find({
    ownerId,
    shopkeeperId,
    'allocations.transactionId': existing._id,
  }).session(session);

  for (const pay of linkedPayments) {
    const matchedAlloc = pay.allocations.find(
      (a) => String(a.transactionId) === String(existing._id)
    );
    const otherAllocs = pay.allocations.filter(
      (a) => String(a.transactionId) !== String(existing._id)
    );

    if (pay.isInitialPayment && otherAllocs.length === 0 && pay.advanceAmountPaise === 0) {
      // Remove the initial payment that was recorded solely for this deleted transaction
      await LedgerEntry.deleteMany(
        { ownerId, referenceType: 'Payment', referenceId: pay._id },
        sessionOpt(session)
      );
      await AuditLog.create(
        [
          {
            ownerId,
            entityType: 'Payment',
            entityId: pay._id,
            action: 'DELETE',
            previousState: pay.toObject(),
            newState: null,
            note: `Removed initial payment ${pay.paymentCode} on deletion of ${existing.transactionCode}`,
          },
        ],
        sessionOpt(session)
      );
      await Payment.deleteOne({ _id: pay._id, ownerId }, sessionOpt(session));
    } else {
      // Standalone payment (or multi-bill payment): preserve payment and convert freed amount to advance credit
      pay.allocations = otherAllocs;
      pay.advanceAmountPaise += matchedAlloc ? matchedAlloc.amountPaise : 0;
      await pay.save(sessionOpt(session));

      const allocDesc =
        otherAllocs.length > 0
          ? `Payment received (${pay.paymentMethod}) for ${otherAllocs
              .map((a) => a.transactionCode)
              .join(', ')}${pay.advanceAmountPaise > 0 ? ' + Advance' : ''}`
          : `Advance payment received (${pay.paymentMethod})`;

      await LedgerEntry.findOneAndUpdate(
        { ownerId, referenceType: 'Payment', referenceId: pay._id },
        { $set: { description: allocDesc } },
        sessionOpt(session)
      );
    }
  }

  await TransactionItem.deleteMany({ transactionId: existing._id, ownerId }, sessionOpt(session));
  await LedgerEntry.deleteMany(
    { ownerId, referenceType: 'Transaction', referenceId: existing._id },
    sessionOpt(session)
  );
  await Transaction.deleteOne({ _id: existing._id, ownerId }, sessionOpt(session));

  await AuditLog.create(
    [
      {
        ownerId,
        entityType: 'Transaction',
        entityId: existing._id,
        action: 'DELETE',
        previousState: prevSnapshot,
        newState: null,
        note: `Deleted transaction ${existing.transactionCode}`,
      },
    ],
    sessionOpt(session)
  );

  const updatedShopkeeper = await syncShopkeeperSummary(ownerId, shopkeeperId, session);

  return {
    deletedTransactionId: existing._id,
    transactionCode: existing.transactionCode,
    shopkeeper: updatedShopkeeper,
  };
}

/**
 * Deletes a Payment record, reverses its allocations on related transactions
 * (and any downstream advance credit consumed from it), removes its ledger entry,
 * logs an AuditLog, and syncs shopkeeper balances.
 */
async function deleteShopkeeperPayment({ ownerId, paymentId }, session = null) {
  const payment = await Payment.findOne({ _id: paymentId, ownerId }).session(session);
  if (!payment) {
    throw new ApiError(404, 'Payment not found');
  }

  const prevSnapshot = payment.toObject();
  const shopkeeperId = payment.shopkeeperId;

  // Reverse allocations on linked transactions
  for (const alloc of payment.allocations || []) {
    const txn = await Transaction.findOne({
      _id: alloc.transactionId,
      ownerId,
      shopkeeperId,
    }).session(session);
    if (txn) {
      txn.paidAmountPaise = Math.max(0, txn.paidAmountPaise - alloc.amountPaise);
      if (payment.isInitialPayment) {
        txn.initialPaymentPaise = Math.max(0, txn.initialPaymentPaise - payment.amountPaise);
      }
      txn.outstandingBalancePaise = Math.max(0, txn.totalAmountPaise - txn.paidAmountPaise);
      txn.status = computeTransactionStatus(txn.totalAmountPaise, txn.paidAmountPaise);
      await txn.save(sessionOpt(session));
    }
  }

  await LedgerEntry.deleteMany(
    { ownerId, referenceType: 'Payment', referenceId: payment._id },
    sessionOpt(session)
  );
  await Payment.deleteOne({ _id: payment._id, ownerId }, sessionOpt(session));

  // If this payment had generated advance credit that was later consumed by another transaction,
  // restore the corresponding unpaid balance on those transactions so netBalance == outstandingDebt.
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);
  const shopkeeperObjId = new mongoose.Types.ObjectId(shopkeeperId);

  const [txnAgg] = await Transaction.aggregate([
    { $match: { ownerId: ownerObjId, shopkeeperId: shopkeeperObjId } },
    {
      $group: {
        _id: null,
        totalSuppliedPaise: { $sum: '$totalAmountPaise' },
        outstandingDebtPaise: { $sum: '$outstandingBalancePaise' },
      },
    },
  ]).session(session);

  const [payAgg] = await Payment.aggregate([
    { $match: { ownerId: ownerObjId, shopkeeperId: shopkeeperObjId } },
    { $group: { _id: null, totalReceivedPaise: { $sum: '$amountPaise' } } },
  ]).session(session);

  const netBalance = (txnAgg?.totalSuppliedPaise || 0) - (payAgg?.totalReceivedPaise || 0);
  const currentDebt = txnAgg?.outstandingDebtPaise || 0;
  let deficit = netBalance - currentDebt;

  if (deficit > 0) {
    const advanceTxns = await Transaction.find({
      ownerId,
      shopkeeperId,
      advanceAppliedPaise: { $gt: 0 },
    })
      .sort({ goodsGivenDate: -1, createdAt: -1 })
      .session(session);

    for (const t of advanceTxns) {
      if (deficit <= 0) break;
      const reverseAmt = Math.min(deficit, t.advanceAppliedPaise);
      if (reverseAmt > 0) {
        t.advanceAppliedPaise -= reverseAmt;
        t.paidAmountPaise = Math.max(0, t.paidAmountPaise - reverseAmt);
        t.outstandingBalancePaise = Math.max(0, t.totalAmountPaise - t.paidAmountPaise);
        t.status = computeTransactionStatus(t.totalAmountPaise, t.paidAmountPaise);
        await t.save(sessionOpt(session));
        deficit -= reverseAmt;
      }
    }
  }

  await AuditLog.create(
    [
      {
        ownerId,
        entityType: 'Payment',
        entityId: payment._id,
        action: 'DELETE',
        previousState: prevSnapshot,
        newState: null,
        note: `Deleted payment ${payment.paymentCode}`,
      },
    ],
    sessionOpt(session)
  );

  const updatedShopkeeper = await syncShopkeeperSummary(ownerId, shopkeeperId, session);

  return {
    deletedPaymentId: payment._id,
    paymentCode: payment.paymentCode,
    shopkeeper: updatedShopkeeper,
  };
}

module.exports = {
  computeTransactionStatus,
  recomputeLedgerRunningBalances,
  syncShopkeeperSummary,
  createGoodsTransaction,
  updateGoodsTransaction,
  deleteGoodsTransaction,
  recordShopkeeperPayment,
  deleteShopkeeperPayment,
};
