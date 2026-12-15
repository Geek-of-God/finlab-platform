// Custom business error class.
// It lets services raise precise HTTP errors (400, 401, 404, 409, etc.)
// that the global handler in app.js automatically converts into a clean JSON response.
class AppError extends Error {
  /**
   * @param {string} message - Client/developer-readable message
   * @param {number} statusCode - HTTP status code (e.g., 400, 401, 403, 404, 409)
   * @param {string} code - Stable machine code for the frontend and tests (e.g., 'INSUFFICIENT_FUNDS')
   */
  constructor(message, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;

    // Preserve the exact stack trace at the point where the error was thrown
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;