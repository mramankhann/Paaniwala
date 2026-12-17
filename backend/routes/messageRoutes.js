const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const {
  listMessages,
  sendMessage,
  markRead,
  unreadCounts,
} = require("../controllers/messageController");

router.use(requireAuth);

// `/unread` must precede `/:orderId` so it isn't captured as an order id.
router.get("/unread", asyncHandler(unreadCounts));
router.get("/:orderId", asyncHandler(listMessages));
router.post("/:orderId", asyncHandler(sendMessage));
router.post("/:orderId/read", asyncHandler(markRead));

module.exports = router;
