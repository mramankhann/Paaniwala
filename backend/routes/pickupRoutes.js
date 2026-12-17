const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const {
  createPickup,
  listMyPickups,
  listIncomingPickups,
  updatePickupStatus,
} = require("../controllers/pickupController");

router.use(requireAuth);

router.post("/", asyncHandler(createPickup));
router.get("/mine", asyncHandler(listMyPickups));
router.get("/incoming", asyncHandler(listIncomingPickups));
router.patch("/:id/status", asyncHandler(updatePickupStatus));

module.exports = router;
