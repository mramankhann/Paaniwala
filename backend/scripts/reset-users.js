// One-shot migration helper: wipes user-side collections and drops the old
// `phone_1` unique index so the new email/password + geo schema can take over.
//
//   node scripts/reset-users.js
//
require("dotenv").config();
const mongoose = require("mongoose");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    // 1. Drop the legacy `phone_1` unique index on users (if present).
    try {
      const indexes = await db.collection("users").indexes();
      if (indexes.some((i) => i.name === "phone_1")) {
        await db.collection("users").dropIndex("phone_1");
        console.log("✓ Dropped phone_1 index");
      }
    } catch (err) {
      console.warn("phone_1 index drop skipped:", err.message);
    }

    // 2. Wipe data that depended on the old shape.
    const cols = ["users", "orders", "otptokens"];
    for (const c of cols) {
      try {
        const r = await db.collection(c).deleteMany({});
        console.log(`✓ Cleared ${c}: ${r.deletedCount} docs`);
      } catch (err) {
        console.warn(`Skipped ${c}:`, err.message);
      }
    }

    console.log("Done. You can register fresh accounts now.");
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
})();
