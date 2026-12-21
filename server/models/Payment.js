const mongoose = require('mongoose');

const allocationSchema = new mongoose.Schema(
  {
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
    },
    transactionCode: {
      type: String,
      trim: true,
      default: '',
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paymentCode: {
      type: String,
      required: true,
      trim: true,
    },
    shopkeeperId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shopkeeper',
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    allocations: {
      type: [allocationSchema],
      default: [],
    },
    advanceAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentDate: {
      type: Date,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'UPI', 'Bank Transfer', 'Other'],
      required: true,
      default: 'Cash',
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    isInitialPayment: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ ownerId: 1, paymentDate: -1 });
paymentSchema.index({ ownerId: 1, shopkeeperId: 1, paymentDate: -1 });
paymentSchema.index({ ownerId: 1, paymentCode: 1 }, { unique: true });

module.exports = mongoose.model('Payment', paymentSchema);
