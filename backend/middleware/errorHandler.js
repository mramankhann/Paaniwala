const AppError = require("../utils/AppError");

// 404 for any route that didn't match — forwarded to errorHandler as JSON.
function notFound(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Centralized error handler (must be mounted last). Maps common Mongoose
// errors to friendly statuses, logs unexpected 5xx errors, and hides internals
// in production. Always responds in the app's { ok, error, ...extra } shape.
function errorHandler(err, req, res, _next) {
  let status = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err.code === 11000) {
    status = 409;
    message = "That value is already in use.";
  } else if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(", ");
  } else if (err.name === "CastError") {
    status = 400;
    message = "Invalid identifier.";
  }

  if (status >= 500) {
    console.error(`${req.method} ${req.originalUrl} ->`, err);
    if (process.env.NODE_ENV === "production") {
      message = "Internal server error";
    }
  }

  res.status(status).json({ ok: false, error: message, ...(err.extra || {}) });
}

module.exports = { notFound, errorHandler };
