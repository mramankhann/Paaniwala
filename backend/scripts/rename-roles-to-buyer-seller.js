// One-shot migration: renames the old "student"/"waterman" naming to the new
// "buyer"/"seller" naming across the whole database.
//
//   1. users.role:   "student"  -> "buyer",   "waterman" -> "seller"
//   2. orders:        field `student`  -> `buyer`,  `waterman` -> `seller`
//   3. reviews:       field `student`  -> `buyer`,  `waterman` -> `seller`
//   4. users.tokenVersion++  so every existing JWT (which still carries the
//      old role) is invalidated and users are forced to log in again.
//
// Safe to run more than once: the $rename steps are no-ops once the old
// fields are gone, and the role update only matches the old values.
//
//   node scripts/rename-roles-to-buyer-seller.js
//
require("dotenv").config();
const mongoose = require("mongoose");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    // 1. User roles
    const toBuyer = await db
      .collection("users")
      .updateMany({ role: "student" }, { $set: { role: "buyer" } });
    const toSeller = await db
      .collection("users")
      .updateMany({ role: "waterman" }, { $set: { role: "seller" } });
    console.log(
      `✓ users: ${toBuyer.modifiedCount} student→buyer, ${toSeller.modifiedCount} waterman→seller`
    );

    // 2. Order relationship fields
    const orders = await db
      .collection("orders")
      .updateMany(
        { $or: [{ student: { $exists: true } }, { waterman: { $exists: true } }] },
        { $rename: { student: "buyer", waterman: "seller" } }
      );
    console.log(`✓ orders: ${orders.modifiedCount} document(s) renamed`);

    // 3. Review relationship fields
    const reviews = await db
      .collection("reviews")
      .updateMany(
        { $or: [{ student: { $exists: true } }, { waterman: { $exists: true } }] },
        { $rename: { student: "buyer", waterman: "seller" } }
      );
    console.log(`✓ reviews: ${reviews.modifiedCount} document(s) renamed`);

    // 4. Invalidate all existing tokens (old role baked into the JWT).
    const bumped = await db
      .collection("users")
      .updateMany({}, { $inc: { tokenVersion: 1 } });
    console.log(
      `✓ users: bumped tokenVersion on ${bumped.modifiedCount} account(s) (everyone must log in again)`
    );

    console.log("Done.");
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    process.exit();
  }
})();
