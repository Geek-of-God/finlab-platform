const Decimal = require('decimal.js');
const AppError = require('./AppError');

// Configuration globale de decimal.js pour les calculs monétaires :
// - precision: 20 chiffres significatifs (aligné avec DECIMAL(19, 4) en PostgreSQL)
// - ROUND_HALF_UP: arrondi commercial classique (ex: 10.235 -> 10.24)
Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

/**
 * Convertit une valeur brute (chaîne Postgres "100.0000", nombre ou Decimal) en objet Decimal sûr.
 */
function toDecimal(value) {
  // Si c'est déjà une instance Decimal, on vérifie simplement qu'elle est finie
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
 * Valide un montant saisi pour un dépôt, retrait ou transfert :
 * - doit être strictement positif (> 0)
 * - ne doit pas avoir plus de 2 décimales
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