const { Router } = require("express");
const {
  register,
  login,
  getMe,
  updateMe,
  updateMyLocation,
  verifyOtp,
  resendVerification,
  forgotPassword,
  showResetForm,
  resetPassword,
  logoutAll,
  savePushToken,
  deletePushToken,
} = require("../controllers/authController");
const {
  listAddresses,
  addAddress,
  removeAddress,
  setDefaultAddress,
} = require("../controllers/addressController");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const { authIpLimiter, authEmailLimiter } = require("../middleware/rateLimiters");

const router = Router();

// Brute-force-prone endpoints are rate-limited on two keys: per-IP (stops an
// attacker cycling many emails from one IP) and per-IP+email (protects a single
// targeted account). Account-level lockout in the login controller complements these.
router.post("/register", authIpLimiter, authEmailLimiter, asyncHandler(register));
router.post("/login", authIpLimiter, authEmailLimiter, asyncHandler(login));
router.post("/verify-otp", authIpLimiter, authEmailLimiter, asyncHandler(verifyOtp));
router.post("/resend-verification", authIpLimiter, authEmailLimiter, asyncHandler(resendVerification));
router.post("/forgot-password", authIpLimiter, authEmailLimiter, asyncHandler(forgotPassword));
router.get("/reset-password", asyncHandler(showResetForm)); // browser HTML form
router.post("/reset-password", asyncHandler(resetPassword)); // form submit
router.post("/logout-all", requireAuth, asyncHandler(logoutAll));

// Expo push token registration (per device); removed on logout.
router.post("/push-token", requireAuth, asyncHandler(savePushToken));
router.delete("/push-token", requireAuth, asyncHandler(deletePushToken));

router.get("/me", requireAuth, asyncHandler(getMe));
router.patch("/me", requireAuth, asyncHandler(updateMe));
router.patch("/me/location", requireAuth, asyncHandler(updateMyLocation));

// Address management
router.get("/me/addresses", requireAuth, asyncHandler(listAddresses));
router.post("/me/addresses", requireAuth, asyncHandler(addAddress));
router.delete("/me/addresses/:id", requireAuth, asyncHandler(removeAddress));
router.patch("/me/addresses/:id/default", requireAuth, asyncHandler(setDefaultAddress));

module.exports = router;
