const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    transactionCode: {
      type: String,
      required: true,
      trim: true,
    },
    shopkeeperId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shopkeeper',
      required: true,
    },
    itemsSummary: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    itemsCount: {
      type: Number,
      required: true,
      min: 1,
    },
    totalAmountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    initialPaymentPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    advanceAppliedPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    paidAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstandingBalancePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'partial', 'settled'],
      default: 'pending',
    },
    goodsGivenDate: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

transactionSchema.index({ ownerId: 1, transactionCode: 1 }, { unique: true });
transactionSchema.index({ ownerId: 1, goodsGivenDate: -1 });
transactionSchema.index({ ownerId: 1, shopkeeperId: 1, goodsGivenDate: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
