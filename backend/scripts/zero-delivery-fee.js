// One-shot migration: removes the delivery fee from existing in-flight orders
// (pending / accepted / out_for_delivery) and recomputes total = subtotal.
// Delivered / cancelled / declined orders are left untouched as history.
//
//   node scripts/zero-delivery-fee.js
//
require("dotenv").config();
const mongoose = require("mongoose");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    const r = await db.collection("orders").updateMany(
      {
        status: { $in: ["pending", "accepted", "out_for_delivery"] },
        deliveryFee: { $gt: 0 },
      },
      // Aggregation pipeline so total can reference the doc's own subtotal.
      [{ $set: { total: "$subtotal", deliveryFee: 0 } }]
    );

    console.log(`✓ Updated ${r.modifiedCount} in-flight order(s) to free delivery`);
    console.log("Done.");
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
})();
