// Operational error with an HTTP status code and optional extra fields that get
// merged into the JSON error response (e.g. { needsVerification: true }).
// Thrown from controllers and handled centrally by errorHandler.
class AppError extends Error {
  constructor(statusCode, message, extra) {
    super(message);
    this.statusCode = statusCode;
    this.extra = extra;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

module.exports = AppError;
