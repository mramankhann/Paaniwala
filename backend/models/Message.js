const mongoose = require("mongoose");

// A single chat message inside an order's conversation. Chat is scoped to one
// order (buyer <-> seller) so address/timing can be coordinated without either
// side sharing a phone number. `senderRole` is denormalized purely so the UI
// can render bubbles without re-resolving the sender against the order.
const MessageSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderRole: { type: String, enum: ["buyer", "seller"], required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    // Set when the counterparty has read the message; null while unread.
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Chat history is always fetched per order in chronological order.
MessageSchema.index({ order: 1, createdAt: 1 });

module.exports = mongoose.model("Message", MessageSchema);
