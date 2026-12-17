const mongoose = require("mongoose");
const Review = require("../models/Review");
const Order = require("../models/Order");
const User = require("../models/User");
const AppError = require("../utils/AppError");

// How long after posting a buyer may delete (retract) their own review. Short
// enough that ratings can't be gamed weeks later, long enough to undo an honest
// mistake. A future admin/moderation role could bypass this to remove fraud.
const REVIEW_DELETE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

// Recompute a seller's average rating + review count from all of their
// reviews so the stored values stay correct over time. Sellers with no
// reviews fall back to the default 5.0 / 0.
async function recomputeRating(sellerId) {
  const agg = await Review.aggregate([
    { $match: { seller: new mongoose.Types.ObjectId(String(sellerId)) } },
    {
      $group: {
        _id: "$seller",
        avg: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);
  const { avg = 5, count = 0 } = agg[0] ?? {};
  await User.findByIdAndUpdate(sellerId, {
    rating: count ? Math.round(avg * 10) / 10 : 5.0,
    reviewCount: count,
  });
}

function publicReview(r) {
  return {
    _id: r._id,
    order: r.order,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    buyer:
      r.buyer && r.buyer.name
        ? { _id: r.buyer._id, name: r.buyer.name }
        : undefined,
  };
}

// POST /api/reviews  — buyer rates a delivered order
async function createReview(req, res) {
  if (req.user.role !== "buyer") {
    throw new AppError(403, "Buyers only");
  }
  const { orderId, rating, comment } = req.body ?? {};
  if (!orderId) {
    throw new AppError(400, "orderId is required");
  }
  const stars = Math.round(Number(rating));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    throw new AppError(400, "Rating must be between 1 and 5 stars");
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  if (order.buyer.toString() !== req.user.sub) {
    throw new AppError(403, "Not your order");
  }
  if (order.status !== "delivered") {
    throw new AppError(400, "You can only review delivered orders");
  }

  const existing = await Review.findOne({ order: order._id });
  if (existing) {
    throw new AppError(409, "You've already reviewed this order");
  }

  const review = await Review.create({
    order: order._id,
    buyer: order.buyer,
    seller: order.seller,
    rating: stars,
    comment: typeof comment === "string" ? comment.trim().slice(0, 500) : "",
  });

  await recomputeRating(order.seller);

  res.status(201).json({ ok: true, review: publicReview(review) });
}

// GET /api/reviews/order/:orderId  — the review for a single order (or null)
async function getOrderReview(req, res) {
  const order = await Order.findById(req.params.orderId).select(
    "buyer seller"
  );
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  const participants = [
    order.buyer.toString(),
    order.seller.toString(),
  ];
  if (!participants.includes(req.user.sub)) {
    throw new AppError(403, "Not your order");
  }
  const review = await Review.findOne({ order: order._id }).populate(
    "buyer",
    "name"
  );
  res.json({ ok: true, review: review ? publicReview(review) : null });
}

// GET /api/reviews/me  — seller: their reviews + summary
async function listMyReviews(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const reviews = await Review.find({ seller: req.user.sub })
    .populate("buyer", "name")
    .sort("-createdAt")
    .limit(100);

  const count = reviews.length;
  const sum = reviews.reduce((s, r) => s + r.rating, 0);
  const average = count ? Math.round((sum / count) * 10) / 10 : 0;
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of reviews) distribution[r.rating] += 1;

  res.json({
    ok: true,
    summary: { average, count, distribution },
    reviews: reviews.map(publicReview),
  });
}

// DELETE /api/reviews/:id — the buyer who wrote a review may retract it within
// REVIEW_DELETE_WINDOW_MS. The seller's rating is recomputed afterwards so the
// stored average/count stay correct.
async function deleteReview(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(404, "Review not found");
  }

  const review = await Review.findById(id);
  if (!review) {
    throw new AppError(404, "Review not found");
  }

  // Only the author can delete their own review. Sellers must never be able to
  // remove the reviews they receive, or they'd just wipe every bad rating.
  if (review.buyer.toString() !== req.user.sub) {
    throw new AppError(403, "You can only delete your own review");
  }

  const age = Date.now() - new Date(review.createdAt).getTime();
  if (age > REVIEW_DELETE_WINDOW_MS) {
    throw new AppError(
      403,
      "Reviews can only be deleted within 24 hours of posting"
    );
  }

  const sellerId = review.seller;
  await review.deleteOne();
  await recomputeRating(sellerId);

  res.json({ ok: true });
}

module.exports = { createReview, getOrderReview, listMyReviews, deleteReview };
