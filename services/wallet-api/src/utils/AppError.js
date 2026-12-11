// Classe d'erreur métier personnalisée.
// Elle permet à nos services de lancer des erreurs HTTP précises (400, 401, 404, 409...)
// que notre gestionnaire global dans app.js transformera automatiquement en JSON propre.
class AppError extends Error {
  /**
   * @param {string} message - Message lisible par le client / développeur
   * @param {number} statusCode - Code HTTP (ex: 400, 401, 403, 404, 409)
   * @param {string} code - Code machine stable pour le front-end et les tests (ex: 'INSUFFICIENT_FUNDS')
   */
  constructor(message, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;

    // Préserve la stack trace exacte à l'endroit où l'erreur a été lancée
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;