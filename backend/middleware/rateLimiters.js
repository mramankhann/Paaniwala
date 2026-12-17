const rateLimit = require("express-rate-limit");

// Shared config for the auth limiters. In-memory store (single-instance);
// swap in a shared store (e.g. Redis) if the API is ever horizontally scaled.
const common = {
  windowMs: 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: "Too many requests. Please slow down." },
};

// Per-IP limiter: catches an attacker cycling many emails from one IP (the
// old email-only keying could be bypassed just by changing the email).
const authIpLimiter = rateLimit({
  ...common,
  max: 30,
  keyGenerator: (req) => req.ip,
});

// Per-IP+email limiter: protects a single targeted account from rapid guesses.
const authEmailLimiter = rateLimit({
  ...common,
  max: 10,
  keyGenerator: (req) => `${req.ip}:${(req.body?.email || "").toLowerCase()}`,
});

module.exports = { authIpLimiter, authEmailLimiter };
