const mongoose = require("mongoose");

const TimelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PICKUP_STATUSES = [
  "pending",
  "accepted",
  "completed",
  "cancelled",
  "declined",
];

// A standalone empty-jar collection visit requested by the buyer. Deliveries
// already collect empties (see Order.jarsReturned), but that only works while
// the buyer keeps ordering — someone who switches sellers or stops buying
// would otherwise be stuck holding jars (and their deposit) forever. This is
// the way out: the buyer asks, the seller comes, the seller records what was
// actually collected.
const PickupSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    address: { type: String, required: true },
    // What the buyer says they're handing back. Advisory only: the seller
    // records the real count in jarsCollected, and that is what the jar
    // ledger in utils/jars.js actually subtracts.
    jarsRequested: { type: Number, required: true, min: 1 },
    jarsCollected: { type: Number, default: 0, min: 0 },
    note: { type: String, trim: true, default: "" },
    status: { type: String, enum: PICKUP_STATUSES, default: "pending" },
    timeline: { type: [TimelineEventSchema], default: [] },
  },
  { timestamps: true }
);

PickupSchema.index({ seller: 1, status: 1, createdAt: -1 });
PickupSchema.index({ buyer: 1, createdAt: -1 });

module.exports = mongoose.model("Pickup", PickupSchema);
module.exports.PICKUP_STATUSES = PICKUP_STATUSES;
