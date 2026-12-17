const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const {
  createOrder,
  reorderOrder,
  listMyOrders,
  listIncoming,
  getOrder,
  updateStatus,
  jarBalances,
} = require("../controllers/orderController");

router.use(requireAuth);

router.post("/", asyncHandler(createOrder));
router.get("/mine", asyncHandler(listMyOrders));
router.get("/incoming", asyncHandler(listIncoming));
// Must precede "/:id" so it isn't captured as an order id.
router.get("/jar-balances", asyncHandler(jarBalances));
router.get("/:id", asyncHandler(getOrder));
router.post("/:id/reorder", asyncHandler(reorderOrder));
router.patch("/:id/status", asyncHandler(updateStatus));

module.exports = router;
