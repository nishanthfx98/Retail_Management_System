/**
 * Converts rupees (number or string) to integer paise.
 */
export function toPaise(rupees) {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const num = Number(rupees);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Converts integer paise to rupee number (2 decimal places).
 */
export function fromPaise(paise) {
  return Number(((Number(paise) || 0) / 100).toFixed(2));
}

/**
 * Formats integer paise in Indian Rupee notation (e.g. ₹15,000 or ₹15,000.50).
 */
export function formatINR(paise, { showZeroDecimals = false } = {}) {
  const num = fromPaise(paise);
  const hasFraction = Math.round(num * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction || showZeroDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(num);
}

export function paiseToInputString(paise) {
  if (!paise && paise !== 0) return '';
  const num = fromPaise(paise);
  return num === 0 ? '0' : String(num);
}
