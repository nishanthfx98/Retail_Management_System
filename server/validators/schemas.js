const { z } = require('zod');

const nonNegInt = z.number().int().min(0);
const posInt = z.number().int().min(1);
const dateField = z.coerce.date();
const optionalDateField = z
  .union([z.coerce.date(), z.literal(''), z.null()])
  .optional()
  .transform((val) => (val instanceof Date && !Number.isNaN(val.getTime()) ? val : null));

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email is required').max(180),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  businessName: z.string().trim().max(160).optional(),
  businessPhone: z.string().trim().max(30).optional(),
  businessAddress: z.string().trim().max(300).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  businessName: z.string().trim().min(1).max(160).optional(),
  businessPhone: z.string().trim().max(30).optional(),
  businessAddress: z.string().trim().max(300).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).max(100).optional(),
});

const shopkeeperSchema = z.object({
  name: z.string().trim().min(1, 'Shopkeeper name is required').max(120),
  shopName: z.string().trim().min(1, 'Shop name is required').max(160),
  phone: z.string().trim().min(5, 'Valid phone number is required').max(30),
  address: z.string().trim().max(350).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

const clothPurchaseSchema = z.object({
  clothName: z.string().trim().min(1, 'Cloth name is required').max(160),
  category: z.string().trim().min(1, 'Category is required').max(100),
  supplierName: z.string().trim().min(1, 'Supplier name is required').max(160),
  purchaseLocation: z.string().trim().min(1, 'Purchase location is required').max(120),
  locationPreset: z.enum(['Bangalore', 'Chennai', 'Coimbatore', 'Tiruppur', 'Other']).optional(),
  purchaseDate: dateField,
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unit: z.string().trim().min(1, 'Unit is required').max(40),
  pricePerUnitPaise: nonNegInt,
  totalAmountPaise: nonNegInt.optional(),
  notes: z.string().trim().max(1000).optional().default(''),
});

const transactionItemInput = z.object({
  clothPurchaseId: z.string().trim().nullable().optional(),
  clothName: z.string().trim().min(1, 'Cloth name is required').max(160),
  category: z.string().trim().max(100).optional().default('General'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unit: z.string().trim().min(1, 'Unit is required').max(40),
  pricePerUnitPaise: nonNegInt,
});

const createTransactionSchema = z.object({
  shopkeeperId: z.string().trim().min(1, 'Shopkeeper is required'),
  items: z.array(transactionItemInput).min(1, 'At least one clothing item is required'),
  goodsGivenDate: dateField,
  dueDate: optionalDateField,
  initialPaymentPaise: nonNegInt.optional().default(0),
  paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']).optional().default('Cash'),
  referenceNumber: z.string().trim().max(120).optional().default(''),
  applyAvailableAdvance: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).optional().default(''),
});

const updateTransactionSchema = z.object({
  items: z.array(transactionItemInput).min(1, 'At least one clothing item is required'),
  goodsGivenDate: dateField,
  dueDate: optionalDateField,
  notes: z.string().trim().max(1000).optional().default(''),
});

const createPaymentSchema = z.object({
  shopkeeperId: z.string().trim().min(1, 'Shopkeeper is required'),
  amountPaise: posInt,
  paymentDate: dateField,
  paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Other']).default('Cash'),
  referenceNumber: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  allocationMode: z.enum(['auto', 'manual', 'advance']).optional().default('auto'),
  relatedTransactionId: z.string().trim().nullable().optional().default(null),
  allocations: z
    .array(
      z.object({
        transactionId: z.string().trim().min(1),
        amountPaise: posInt,
      })
    )
    .optional()
    .default([]),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateSettingsSchema,
  shopkeeperSchema,
  clothPurchaseSchema,
  createTransactionSchema,
  updateTransactionSchema,
  createPaymentSchema,
};
