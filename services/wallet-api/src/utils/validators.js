const AppError = require('./AppError');

// Regex simple et robuste pour vérifier un format d'email valide
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valide et nettoie les données d'inscription.
 * Retourne des champs normalisés pour ne jamais stocker d'espaces parasites.
 */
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

  // Exige au minimum 8 caractères avec au moins 1 lettre et 1 chiffre
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    throw new AppError(
      'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.',
      400,
      'VALIDATION_ERROR'
    );
  }

  return { fullName, email, password };
}

/**
 * Valide et nettoie les données de connexion.
 */
function validateLoginInput(body = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email) || !password) {
    throw new AppError('Email et mot de passe requis.', 400, 'VALIDATION_ERROR');
  }

  return { email, password };
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
};