const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const ApiError = require('../utils/apiError');

function signToken(userId) {
  return jwt.sign({ id: userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    businessName: user.businessName,
    businessPhone: user.businessPhone,
    businessAddress: user.businessAddress,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function register(req, res, next) {
  try {
    const { name, email, password, businessName, businessPhone, businessAddress } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      businessName: businessName || 'Sri Textiles & Trading',
      businessPhone: businessPhone || '',
      businessAddress: businessAddress || '',
    });

    const token = signToken(user._id);
    res.status(201).json({
      success: true,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const token = signToken(user._id);
    res.json({
      success: true,
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    res.json({
      success: true,
      user: sanitizeUser(req.user),
    });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const { name, businessName, businessPhone, businessAddress, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    if (name !== undefined) user.name = name;
    if (businessName !== undefined) user.businessName = businessName;
    if (businessPhone !== undefined) user.businessPhone = businessPhone;
    if (businessAddress !== undefined) user.businessAddress = businessAddress;

    if (newPassword) {
      if (!currentPassword) {
        throw new ApiError(400, 'Current password is required to set a new password');
      }
      const match = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!match) {
        throw new ApiError(400, 'Current password is incorrect');
      }
      user.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    await user.save();
    res.json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, getMe, updateSettings };
