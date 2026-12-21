const mongoose = require('mongoose');

const transactionItemSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
    },
    clothPurchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ClothPurchase',
      default: null,
    },
    clothName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
      maxlength: 100,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      default: 'pieces',
      maxlength: 40,
    },
    pricePerUnitPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    totalPaise: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { timestamps: true }
);

transactionItemSchema.index({ transactionId: 1 });

module.exports = mongoose.model('TransactionItem', transactionItemSchema);
