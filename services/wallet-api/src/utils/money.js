const Decimal = require('decimal.js');
const AppError = require('./AppError');

// Global decimal.js configuration for monetary calculations:
// - precision: 20 significant digits (aligned with PostgreSQL DECIMAL(19, 4))
// - ROUND_HALF_UP: standard commercial rounding (e.g., 10.235 -> 10.24)
Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

/**
 * Converts a raw value (PostgreSQL string "100.0000", number, or Decimal) into a safe Decimal object.
 */
function toDecimal(value) {
  // If it is already a Decimal instance, verify that it is finite
  if (Decimal.isDecimal(value)) {
    if (!value.isFinite()) {
      throw new AppError('Montant non fini interdit.', 400, 'INVALID_AMOUNT');
    }
    return value;
  }

  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '') ||
    typeof value === 'boolean' ||
    typeof value === 'object'
  ) {
    throw new AppError('Montant invalide.', 400, 'INVALID_AMOUNT');
  }

  try {
    const decimal = new Decimal(value);
    if (!decimal.isFinite()) {
      throw new AppError('Montant non fini interdit.', 400, 'INVALID_AMOUNT');
    }
    return decimal;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Format de montant invalide.', 400, 'INVALID_AMOUNT');
  }
}

/**
 * Validates an amount entered for a deposit, withdrawal, or transfer:
 * - it must be strictly positive (> 0)
 * - it must not have more than 2 decimal places
 */
function parsePositiveAmount(rawAmount) {
  const amount = toDecimal(rawAmount);

  if (amount.lte(0)) {
    throw new AppError('Le montant doit être strictement supérieur à 0.', 400, 'INVALID_AMOUNT');
  }

  if (amount.decimalPlaces() > 2) {
    throw new AppError('Le montant ne peut pas contenir plus de 2 décimales.', 400, 'INVALID_AMOUNT');
  }

  return amount;
}

function add(a, b) {
  return toDecimal(a).plus(toDecimal(b));
}

function subtract(a, b) {
  return toDecimal(a).minus(toDecimal(b));
}

function isGreaterThanOrEqual(a, b) {
  return toDecimal(a).gte(toDecimal(b));
}

function isEqual(a, b) {
  return toDecimal(a).eq(toDecimal(b));
}

function toDbString(value) {
  return toDecimal(value).toFixed(4);
}

function formatMoney(value) {
  return toDecimal(value).toFixed(2);
}

module.exports = {
  Decimal,
  toDecimal,
  parsePositiveAmount,
  add,
  subtract,
  isGreaterThanOrEqual,
  isEqual,
  toDbString,
  formatMoney,
};