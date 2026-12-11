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
 * Valide le header HTTP Idempotency-Key exigé sur chaque mouvement d'argent.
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
 * Valide une description optionnelle de transaction.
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
 * Valide le corps d'une demande de transfert (email du destinataire + description).
 * Note : le montant est validé séparément par money.parsePositiveAmount().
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

module.exports = {
  validateRegisterInput,
  validateLoginInput,
  validateIdempotencyKey,
  validateDescription,
  validateTransferInput,
};