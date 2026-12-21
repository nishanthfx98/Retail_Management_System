const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    businessName: {
      type: String,
      trim: true,
      default: 'Sri Textiles & Trading',
      maxlength: 160,
    },
    businessPhone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 30,
    },
    businessAddress: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    role: {
      type: String,
      enum: ['owner', 'staff'],
      default: 'owner',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
