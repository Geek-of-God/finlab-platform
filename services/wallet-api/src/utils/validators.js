const AppError = require('./AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterInput(body = {}) {
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (fullName.length < 2 || fullName.length > 120) {
    throw new AppError('Le nom complet doit contenir entre 2 et 120 caractères.', 400, 'VALIDATION_ERROR');
  }

  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    throw new AppError('Adresse email invalide.', 400, 'VALIDATION_ERROR');
  }

  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    throw new AppError(
      'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.',
      400,
      'VALIDATION_ERROR'
    );
  }

  return { fullName, email, password };
}

function validateLoginInput(body = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email) || !password) {
    throw new AppError('Email et mot de passe requis.', 400, 'VALIDATION_ERROR');
  }

  return { email, password };
}

/**
 * Validates the HTTP Idempotency-Key header required for every money movement.
 */
function validateIdempotencyKey(rawKey) {
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!key) {
    throw new AppError(
      'Le header Idempotency-Key est obligatoire pour cette opération.',
      400,
      'IDEMPOTENCY_KEY_REQUIRED'
    );
  }

  if (key.length < 8 || key.length > 128) {
    throw new AppError(
      'Idempotency-Key doit contenir entre 8 et 128 caractères.',
      400,
      'VALIDATION_ERROR'
    );
  }

  return key;
}

/**
 * Validates an optional transaction description.
 */
function validateDescription(rawDescription) {
  if (rawDescription === undefined || rawDescription === null || rawDescription === '') {
    return null;
  }
  if (typeof rawDescription !== 'string') {
    throw new AppError('La description doit être une chaîne de caractères.', 400, 'VALIDATION_ERROR');
  }
  const trimmed = rawDescription.trim();
  if (trimmed.length > 255) {
    throw new AppError('La description ne peut pas dépasser 255 caractères.', 400, 'VALIDATION_ERROR');
  }
  return trimmed || null;
}

/**
 * Validates a transfer request body (recipient email and description).
 * Note: the amount is validated separately by money.parsePositiveAmount().
 */
function validateTransferInput(body = {}) {
  const recipientEmail =
    typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';

  if (!EMAIL_REGEX.test(recipientEmail)) {
    throw new AppError('Email du destinataire invalide.', 400, 'VALIDATION_ERROR');
  }

  return {
    recipientEmail,
    description: validateDescription(body.description),
  };
}





const ALLOWED_TX_TYPES = new Set(['deposit', 'withdraw', 'transfer']);
const ALLOWED_TX_STATUSES = new Set(['pending', 'completed', 'failed']);
const ALLOWED_DIRECTIONS = new Set(['in', 'out']);

/**
 * Validates filtering and pagination parameters for transaction history.
 */
function validateHistoryQuery(query = {}) {
  const page = query.page !== undefined ? Number(query.page) : 1;
  const limit = query.limit !== undefined ? Number(query.limit) : 10;

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError('Le paramètre page doit être un entier >= 1.', 400, 'VALIDATION_ERROR');
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new AppError('Le paramètre limit doit être compris entre 1 et 50.', 400, 'VALIDATION_ERROR');
  }

  const type = query.type ? String(query.type).trim() : null;
  if (type && !ALLOWED_TX_TYPES.has(type)) {
    throw new AppError('Filtre type invalide (deposit, withdraw, transfer).', 400, 'VALIDATION_ERROR');
  }

  const status = query.status ? String(query.status).trim() : null;
  if (status && !ALLOWED_TX_STATUSES.has(status)) {
    throw new AppError('Filtre status invalide (pending, completed, failed).', 400, 'VALIDATION_ERROR');
  }

  const direction = query.direction ? String(query.direction).trim().toLowerCase() : null;
  if (direction && !ALLOWED_DIRECTIONS.has(direction)) {
    throw new AppError('Filtre direction invalide (in, out).', 400, 'VALIDATION_ERROR');
  }

  let fromDate = null;
  if (query.from) {
    fromDate = new Date(query.from);
    if (Number.isNaN(fromDate.getTime())) {
      throw new AppError('Date "from" invalide.', 400, 'VALIDATION_ERROR');
    }
  }

  let toDate = null;
  if (query.to) {
    toDate = new Date(query.to);
    if (Number.isNaN(toDate.getTime())) {
      throw new AppError('Date "to" invalide.', 400, 'VALIDATION_ERROR');
    }
  }

  return { page, limit, type, status, direction, fromDate, toDate };
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
  validateIdempotencyKey,
  validateDescription,
  validateTransferInput,
  validateHistoryQuery,
};