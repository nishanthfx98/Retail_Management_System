const mongoose = require('mongoose');

const shopkeeperSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 350,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    totalSuppliedPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalReceivedPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstandingDebtPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    advanceCreditPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSuppliedDate: {
      type: Date,
      default: null,
    },
    lastPaymentDate: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

shopkeeperSchema.index({ ownerId: 1, name: 1 });
shopkeeperSchema.index({ ownerId: 1, phone: 1 });
shopkeeperSchema.index({ name: 'text', shopName: 'text', phone: 'text' });

module.exports = mongoose.model('Shopkeeper', shopkeeperSchema);
