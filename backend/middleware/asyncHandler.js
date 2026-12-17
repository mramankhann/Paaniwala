// Wraps an async route handler so any rejected promise is forwarded to the
// centralized error middleware instead of needing a try/catch in every handler.
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
