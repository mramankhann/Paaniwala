// Copy to backend/scripts/seed-demo.cjs and run with node scripts/seed-demo.cjs.
const path = require("node:path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { CATALOG_LIST } = require("../constants/catalog");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const accounts = [
  {
    name: "Demo Buyer",
    email: "buyer.demo@paaniwala.example",
    password: "BuyerDemo123!",
    role: "buyer",
    addresses: [{ label: "Demo Home", line: "Demo Home, Bhopal", type: "home", isDefault: true }],
  },
  {
    name: "Demo Seller",
    email: "seller.demo@paaniwala.example",
    password: "SellerDemo123!",
    role: "seller",
    businessName: "Demo Water Supply",
    businessAddress: "Demo Water Supply, Bhopal",
    products: CATALOG_LIST.map((product) => ({ ...product, active: true })),
    isOnline: true,
  },
];

async function seedDemo() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in backend/.env");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  for (const { password, ...account } of accounts) {
    if (await User.exists({ email: account.email })) {
      console.log(`Skipped existing account: ${account.email}`);
      continue;
    }
    await User.create({
      ...account,
      passwordHash: await bcrypt.hash(password, 10),
      emailVerified: true,
      status: "active",
      location: { type: "Point", coordinates: [77.4126, 23.2599] },
    });
    console.log(`Created ${account.role}: ${account.email}`);
  }
}

seedDemo().catch((error) => {
  console.error("Demo seed failed:", error.name, error.code || "", 
    error.message === "MONGODB_URI is missing in backend/.env" ? error.message : "Check the database connection and schema.");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
