const { Router } = require("express");
const rateLimit = require("express-rate-limit");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const { supportChat } = require("../controllers/supportController");

const router = Router();

// All support-chat endpoints require a logged-in user.
router.use(requireAuth);

// Cap AI calls per user so a single client can't burn the shared NVIDIA
// free-tier quota (account-wide ~40 req/min) or run up cost. Keyed by user id
// (requireAuth runs first, so req.user is set); falls back to IP just in case.
const supportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.sub || req.ip,
  message: {
    ok: false,
    error: "You're sending messages too fast. Please wait a moment.",
  },
});

router.post("/chat", supportLimiter, asyncHandler(supportChat));

module.exports = router;
