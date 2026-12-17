const mongoose = require("mongoose");

const OrderItemSchema = new mongoose.Schema(
  {
    jarSize: { type: Number, required: true }, // 20, 10, 5
    title: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    pricePerJar: { type: Number, required: true },
  },
  { _id: false }
);

const TimelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

// Tracked-stock quantities decremented from the seller's inventory when this
// order was placed, so they can be added back if the order is cancelled or
// declined. Only tracked items (trackStock=true) appear here — untracked items
// are treated as unlimited and are never reserved.
const StockReservedSchema = new mongoose.Schema(
  {
    jarSize: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const ORDER_STATUSES = [
  "pending",
  "accepted",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "declined",
];

const OrderSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: { type: [OrderItemSchema], required: true },
    subtotal: { type: Number, required: true },
    // Matches the DELIVERY_FEE constant (0 in v1 — no delivery fee). The order
    // controller always sets this explicitly; the default is just a safe
    // fallback so it can't silently disagree with the constant.
    deliveryFee: { type: Number, required: true, default: 0 },
    total: { type: Number, required: true },
    address: { type: String, required: true },
    paymentMethod: {
      type: String,
      enum: ["cod", "upi", "qr"],
      default: "cod",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "refunded"],
      default: "pending",
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
    },
    // Delivery timing. "asap" = deliver now (seller must be online);
    // "scheduled" = deliver within a seller-configured future slot, in which
    // case scheduledSlot carries the concrete window + human label.
    deliveryType: {
      type: String,
      enum: ["asap", "scheduled"],
      default: "asap",
    },
    scheduledSlot: {
      start: Date,
      end: Date,
      label: String,
    },
    // Empty jars the seller collected back from the buyer at delivery. Used to
    // track each buyer's outstanding (unreturned) jar count per seller. The
    // deposit money itself is settled offline — this is a count only.
    jarsReturned: { type: Number, default: 0, min: 0 },
    // What was decremented from the seller's tracked inventory for this order
    // (see StockReservedSchema). Empty when no tracked items were involved.
    stockReserved: { type: [StockReservedSchema], default: [] },
    timeline: { type: [TimelineEventSchema], default: [] },
  },
  { timestamps: true }
);

OrderSchema.index({ seller: 1, status: 1, createdAt: -1 });
OrderSchema.index({ buyer: 1, createdAt: -1 });
// Speeds up per-slot capacity counts (group by scheduledSlot.start).
OrderSchema.index({ seller: 1, "scheduledSlot.start": 1 });

module.exports = mongoose.model("Order", OrderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
