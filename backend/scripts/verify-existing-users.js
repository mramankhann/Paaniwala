// One-shot migration: mark all EXISTING users as email-verified so they aren't
// locked out when the email-verification requirement is introduced. New signups
// after this still go through the normal verification flow.
//
//   node scripts/verify-existing-users.js
//
require("dotenv").config();
const mongoose = require("mongoose");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    const r = await db.collection("users").updateMany(
      { emailVerified: { $ne: true } },
      {
        $set: { emailVerified: true, status: "active" },
        $unset: { emailVerifyToken: "", emailVerifyExpires: "" },
      }
    );

    console.log(`✓ Marked ${r.modifiedCount} existing user(s) as verified`);
    console.log("Done.");
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
})();
