const mongoose = require('mongoose');

const ledgerEntrySchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    shopkeeperId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shopkeeper',
      required: true,
    },
    entryDate: {
      type: Date,
      required: true,
    },
    entryType: {
      type: String,
      enum: ['goods_supplied', 'payment_received', 'transaction_adjusted'],
      required: true,
    },
    referenceType: {
      type: String,
      enum: ['Transaction', 'Payment'],
      required: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    referenceCode: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    debitPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    creditPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Signed running balance in paise:
    // > 0 => Debt (shopkeeper owes father)
    // < 0 => Advance Credit (father holds advance from shopkeeper)
    // = 0 => Settled
    runningBalancePaise: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

ledgerEntrySchema.index({ ownerId: 1, shopkeeperId: 1, entryDate: 1, createdAt: 1 });

module.exports = mongoose.model('LedgerEntry', ledgerEntrySchema);
