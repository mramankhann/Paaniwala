const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const {
  createReview,
  getOrderReview,
  listMyReviews,
  deleteReview,
} = require("../controllers/reviewController");

router.use(requireAuth);

router.post("/", asyncHandler(createReview));
router.get("/me", asyncHandler(listMyReviews));
router.get("/order/:orderId", asyncHandler(getOrderReview));
router.delete("/:id", asyncHandler(deleteReview));

module.exports = router;
