/**
 * Integer paise financial helpers to avoid floating-point precision drift.
 * 1 INR = 100 paise.
 */

function toPaise(rupees) {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const num = typeof rupees === 'string' ? Number(rupees.trim()) : Number(rupees);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

function fromPaise(paise) {
  return Number(((Number(paise) || 0) / 100).toFixed(2));
}

function assertIntegerPaise(value, fieldName = 'amount') {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer in paise`);
  }
  return value;
}

function calcLineTotalPaise(quantity, pricePerUnitPaise) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Quantity must be greater than zero');
  }
  assertIntegerPaise(pricePerUnitPaise, 'pricePerUnitPaise');
  return Math.round(qty * pricePerUnitPaise);
}

module.exports = {
  toPaise,
  fromPaise,
  assertIntegerPaise,
  calcLineTotalPaise,
};
