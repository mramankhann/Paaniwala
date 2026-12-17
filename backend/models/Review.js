const mongoose = require("mongoose");

// A customer's rating + comment for a single delivered order. One review per
// order is enforced by the unique index on `order`.
const ReviewSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, default: "", maxlength: 500 },
  },
  { timestamps: true }
);

ReviewSchema.index({ seller: 1, createdAt: -1 });

module.exports = mongoose.model("Review", ReviewSchema);
