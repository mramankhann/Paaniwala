const mongoose = require("mongoose");

const AddressSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    line: { type: String, required: true },
    type: {
      type: String,
      enum: ["home", "hostel", "office", "other"],
      default: "home",
    },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

// GeoJSON Point: [longitude, latitude]
const PointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: { type: [Number], required: true },
  },
  { _id: false }
);

// Seller delivery availability. Drives the concrete scheduled slots buyers
// pick at checkout. A single daily window (openTime→closeTime) stepped by
// slotMinutes, minus daysOff. capacityPerSlot is max jars per window
// (0 = unlimited) — not orders.
const AvailabilitySchema = new mongoose.Schema(
  {
    schedulingEnabled: { type: Boolean, default: false },
    openTime: { type: String, default: "06:00" }, // "HH:MM" 24h
    closeTime: { type: String, default: "22:00" },
    slotMinutes: { type: Number, default: 120 },
    capacityPerSlot: { type: Number, default: 0 }, // 0 = unlimited jars
    daysOff: { type: [Number], default: [] }, // 0=Sun … 6=Sat
  },
  { _id: false }
);

// A product a seller sells (bottle / jar). Identified within a seller by
// its size in litres, which keeps it compatible with the order pipeline.
const ProductSchema = new mongoose.Schema(
  {
    jarSize: { type: Number, required: true, min: 1 }, // size in litres
    title: { type: String, required: true, trim: true },
    desc: { type: String, trim: true, default: "" },
    price: { type: Number, required: true, min: 0 },
    active: { type: Boolean, default: true },
    // Optional, seller-managed stock tracking. When trackStock is off the item
    // is treated as always available. `stock` is adjusted manually by the
    // seller (no auto-decrement on orders); the item is "low" at/below
    // lowStockThreshold and "out" at 0.
    trackStock: { type: Boolean, default: false },
    stock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    // Last low-stock level the seller was alerted at, for once-per-cross
    // debounce (see utils/stock.js): 0 = ok, 1 = low, 2 = out. Bumped only when
    // a sale pushes the item into a worse level (the alert fires then); reset to
    // 0 on restock so the next crossing alerts again.
    stockAlertLevel: { type: Number, default: 0 },
  },
  { _id: true }
);

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["buyer", "seller"], required: true },
    // Optional contact number — used for COD coordination, no longer the
    // primary identifier and no uniqueness constraint.
    phone: { type: String, trim: true },
    // Profile photo as a base64 data URI (data:image/...). Intentionally
    // default-selected (unlike paymentQr) so it flows through the public seller
    // view + order populates — the whole point is that buyer<->seller each see
    // the other's photo. Base64 in Mongo is heavy at scale; move to object
    // storage (store a URL instead) later.
    avatar: { type: String, default: "" },
    status: {
      type: String,
      enum: ["active", "suspended", "pending"],
      default: "active",
    },

    // Email verification. New accounts start unverified and must enter the
    // OTP emailed to them before they can log in. OTP is stored hashed.
    emailVerified: { type: Boolean, default: false },
    emailVerifyToken: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    emailVerifyAttempts: { type: Number, default: 0, select: false },

    // Password reset. Token is stored hashed with a short expiry.
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },

    // Bumped to invalidate all previously issued JWTs (logout-all, password
    // reset, ban). Tokens embed this value as `tv`; requireAuth rejects any
    // token whose `tv` no longer matches.
    tokenVersion: { type: Number, default: 0 },

    // Brute-force protection. After too many failed logins the account is
    // temporarily locked until `lockUntil`. Both hidden from normal queries.
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },

    // Expo push notification tokens, one per device the user has logged in on.
    // Hidden by default (select:false); the notify service opts in explicitly.
    pushTokens: { type: [String], default: [], select: false },

    // Real-time geolocation captured at registration (or refreshed later).
    location: { type: PointSchema, required: false },

    // ── Buyer fields ───────────────────────────────────────────────────
    addresses: [AddressSchema],

    // ── Seller fields ──────────────────────────────────────────────────
    businessName: { type: String, trim: true },
    businessAddress: { type: String, trim: true },
    products: { type: [ProductSchema], default: [] },
    isOnline: { type: Boolean, default: true },
    // Scheduled-delivery config (see AvailabilitySchema). Always present with
    // schema defaults so buyers/sellers get a predictable shape.
    availability: { type: AvailabilitySchema, default: () => ({}) },
    serviceRadiusKm: { type: Number, default: 5 },
    rating: { type: Number, default: 5.0 },
    reviewCount: { type: Number, default: 0 },
    deliveryCount: { type: Number, default: 0 },

    // Manual payment details customers use to pay the seller directly
    // (no payment gateway). `upiId` is a plain VPA string; `paymentQr` is a
    // base64 data URI of the seller's uploaded QR image. The QR can be
    // large, so it's excluded from queries by default (opt in with select).
    upiId: { type: String, trim: true },
    paymentQr: { type: String, select: false },
  },
  { timestamps: true }
);

// 2dsphere index enables $geoNear / $near queries for nearby sellers.
UserSchema.index({ location: "2dsphere" });

module.exports = mongoose.model("User", UserSchema);
