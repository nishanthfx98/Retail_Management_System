const mongoose = require('mongoose');

const clothPurchaseSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clothName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    purchaseLocation: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    locationPreset: {
      type: String,
      enum: ['Bangalore', 'Chennai', 'Coimbatore', 'Tiruppur', 'Other'],
      default: 'Other',
    },
    purchaseDate: {
      type: Date,
      required: true,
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
    totalAmountPaise: {
      type: Number,
      required: true,
      min: 0,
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

clothPurchaseSchema.index({ ownerId: 1, purchaseLocation: 1 });
clothPurchaseSchema.index({ ownerId: 1, purchaseDate: -1 });
clothPurchaseSchema.index({ clothName: 'text', supplierName: 'text', category: 'text' });

module.exports = mongoose.model('ClothPurchase', clothPurchaseSchema);
