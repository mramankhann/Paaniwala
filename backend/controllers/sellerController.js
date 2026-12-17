const mongoose = require("mongoose");
const User = require("../models/User");
const Order = require("../models/Order");
const AppError = require("../utils/AppError");
const { generateSlots, parseHHMM } = require("../utils/slots");
const { stockLevel } = require("../utils/stock");
const { outstandingJars } = require("../utils/jars");
const { bookedJarsBySlot } = require("../utils/slotCapacity");

// Ratings-based ranking knobs. A seller's rating only influences the
// "top rated" sort once they have at least MIN_RATED_REVIEWS reviews; below
// that they're treated as neutral (ranked after rated sellers). The badge
// needs both enough reviews and a high enough average.
const MIN_RATED_REVIEWS = 3;
const TOP_RATED_MIN_RATING = 4.5;

// Public-facing subset of a seller's availability (no internal capacity — the
// buyer sees per-slot `full` flags instead).
function publicAvailability(av) {
  if (!av) return undefined;
  return {
    schedulingEnabled: !!av.schedulingEnabled,
    openTime: av.openTime ?? "06:00",
    closeTime: av.closeTime ?? "22:00",
    slotMinutes: av.slotMinutes ?? 120,
    daysOff: av.daysOff ?? [],
  };
}

// Compute the seller's upcoming delivery slots and flag any that are full.
// Capacity is measured in jars (sum of item quantities), not orders.
// `remaining` is null when capacity is unlimited (0).
async function computeSlotsWithCapacity(seller) {
  const slots = generateSlots(seller.availability);
  if (slots.length === 0) return [];

  const capacity = Number(seller.availability?.capacityPerSlot) || 0;
  if (capacity <= 0) {
    return slots.map((s) => ({ ...s, full: false, remaining: null }));
  }

  const earliest = new Date(slots[0].start);
  const bookedByStart = await bookedJarsBySlot(seller._id, earliest);

  return slots.map((s) => {
    const booked = bookedByStart.get(s.start) ?? 0;
    const remaining = Math.max(0, capacity - booked);
    return { ...s, full: remaining <= 0, remaining };
  });
}

function publicSeller(w, extras = {}) {
  return {
    _id: w._id,
    name: w.name ?? "",
    businessName: w.businessName ?? w.name ?? "Seller",
    avatar: w.avatar || null,
    phone: w.phone,
    businessAddress: w.businessAddress,
    location: w.location,
    isOnline: w.isOnline !== false,
    rating: w.rating ?? 5.0,
    reviewCount: w.reviewCount ?? 0,
    deliveryCount: w.deliveryCount ?? 0,
    topRated:
      (w.reviewCount ?? 0) >= MIN_RATED_REVIEWS &&
      (w.rating ?? 0) >= TOP_RATED_MIN_RATING,
    serviceRadiusKm: w.serviceRadiusKm ?? 5,
    upiId: w.upiId,
    ...extras,
  };
}

// GET /api/sellers?lat=&lng=&maxKm=&sort=
// With lat/lng, returns sellers within range plus a `distanceKm` field, sorted
// by proximity (default) or by rating when sort=top_rated. Without coords it
// falls back to a non-geo sort. `top_rated` boosts higher-rated sellers but
// only counts a rating once the seller has enough reviews (MIN_RATED_REVIEWS).
async function listSellers(req, res) {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const maxKm = parseFloat(req.query.maxKm);
  const sort = req.query.sort === "top_rated" ? "top_rated" : "nearest";

  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

  // Neutralize under-reviewed sellers to 0 so a lone 5-star can't outrank
  // established sellers; qualified sellers keep their real rating.
  const rankStage = {
    $addFields: {
      rankRating: {
        $cond: [
          { $gte: [{ $ifNull: ["$reviewCount", 0] }, MIN_RATED_REVIEWS] },
          { $ifNull: ["$rating", 0] },
          0,
        ],
      },
    },
  };

  if (hasCoords) {
    const pipeline = [
      {
        $geoNear: {
          near: { type: "Point", coordinates: [lng, lat] },
          distanceField: "distanceMeters",
          spherical: true,
          query: { role: "seller", status: "active" },
          // Broad search cap (buyer-side). Each seller's own serviceRadiusKm
          // is enforced in the next $match.
          ...(Number.isFinite(maxKm)
            ? { maxDistance: maxKm * 1000 }
            : {}),
        },
      },
      // Only show sellers who deliver to this buyer (distance ≤ their radius).
      {
        $match: {
          $expr: {
            $lte: [
              "$distanceMeters",
              {
                $multiply: [
                  { $ifNull: ["$serviceRadiusKm", 5] },
                  1000,
                ],
              },
            ],
          },
        },
      },
      ...(sort === "top_rated"
        ? [
            rankStage,
            { $sort: { rankRating: -1, reviewCount: -1, distanceMeters: 1 } },
          ]
        : []),
      { $limit: 50 },
      // QR images are large; never ship them in the nearby list.
      { $project: { paymentQr: 0 } },
    ];
    const results = await User.aggregate(pipeline);
    return res.json({
      ok: true,
      sellers: results.map((w) =>
        publicSeller(w, {
          distanceKm: w.distanceMeters
            ? Math.round((w.distanceMeters / 1000) * 10) / 10
            : undefined,
        })
      ),
    });
  }

  // Fallback when buyer hasn't shared their location.
  if (sort === "top_rated") {
    const results = await User.aggregate([
      { $match: { role: "seller", status: "active" } },
      rankStage,
      { $sort: { rankRating: -1, reviewCount: -1, deliveryCount: -1 } },
      { $limit: 50 },
      { $project: { paymentQr: 0 } },
    ]);
    return res.json({
      ok: true,
      sellers: results.map((w) => publicSeller(w)),
    });
  }

  const sellers = await User.find({ role: "seller", status: "active" })
    .sort("-deliveryCount -rating")
    .limit(50);
  res.json({ ok: true, sellers: sellers.map((w) => publicSeller(w)) });
}

// Derived low/out-of-stock flags for a product. Untracked items are always
// considered in stock (trackStock off = unlimited).
// Public storefront stock flags. Alert levels stay 0/1/2 in utils/stock.js;
// "medium" is UI-only (threshold < stock ≤ 2× threshold).
function stockState(p) {
  const track = !!p.trackStock;
  if (!track) {
    return {
      outOfStock: false,
      lowStock: false,
      mediumStock: false,
      stockStatus: "untracked",
    };
  }
  const stock = Number(p.stock) || 0;
  const threshold = Number(p.lowStockThreshold) || 0;
  if (stock <= 0) {
    return {
      outOfStock: true,
      lowStock: false,
      mediumStock: false,
      stockStatus: "out",
    };
  }
  if (stock <= threshold) {
    return {
      outOfStock: false,
      lowStock: true,
      mediumStock: false,
      stockStatus: "low",
    };
  }
  const mediumCap = Math.max(threshold * 2, threshold + 1);
  if (stock <= mediumCap) {
    return {
      outOfStock: false,
      lowStock: false,
      mediumStock: true,
      stockStatus: "medium",
    };
  }
  return {
    outOfStock: false,
    lowStock: false,
    mediumStock: false,
    stockStatus: "ok",
  };
}

// Map a seller's stored products to the public catalog shape. A seller only
// offers what they've listed themselves: no items (or every item hidden)
// yields an empty storefront rather than a stand-in catalog, so buyers are
// never shown something the seller can't actually deliver.
// Out-of-stock items are kept (flagged) so the storefront can show them
// disabled rather than hiding them. `stock` is null for untracked/unlimited.
function sellerItems(w) {
  return (w.products ?? [])
    .filter((p) => p.active !== false)
    .sort((a, b) => b.jarSize - a.jarSize)
    .map((p) => ({
      jarSize: p.jarSize,
      title: p.title,
      desc: p.desc ?? "",
      price: p.price,
      ...stockState(p),
      stock: p.trackStock ? p.stock : null,
    }));
}

// GET /api/sellers/:id — single seller + catalog (+ payment details so the
// buyer can pay the seller directly via their UPI ID / QR).
async function getSeller(req, res) {
  const w = await User.findOne({
    _id: req.params.id,
    role: "seller",
  }).select("+paymentQr");
  if (!w) throw new AppError(404, "Seller not found");

  // `pendingJars` lets the storefront and checkout remind a returning buyer
  // about empties they still hold from this seller before they order again.
  const [slots, pendingJars] = await Promise.all([
    computeSlotsWithCapacity(w),
    req.user.role === "buyer" ? outstandingJars(w._id, req.user.sub) : 0,
  ]);

  res.json({
    ok: true,
    seller: publicSeller(w, {
      items: sellerItems(w),
      paymentQr: w.paymentQr ?? null,
      availability: publicAvailability(w.availability),
      slots,
      pendingJars,
    }),
  });
}

// ── Per-seller product management ────────────────────────────────────────────

// Validate an optional whole-number count (stock, thresholds). Throws on
// negative or non-integer input.
function parseNonNegInt(v, label) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) {
    throw new AppError(400, `${label} must be a whole number (0 or more)`);
  }
  return n;
}

function sanitizeProduct(raw) {
  const jarSize = parseInt(raw?.jarSize, 10);
  if (!Number.isFinite(jarSize) || jarSize <= 0) {
    throw new AppError(400, "Size (in litres) must be a positive number");
  }
  const title = String(raw?.title ?? "").trim();
  if (!title) throw new AppError(400, "Name is required");
  const price = Number(raw?.price);
  if (!Number.isFinite(price) || price < 0) {
    throw new AppError(400, "Price must be 0 or more");
  }
  const product = {
    jarSize,
    title,
    desc: raw?.desc ? String(raw.desc).trim() : "",
    price: Math.round(price),
    active: raw?.active !== false,
    trackStock: raw?.trackStock === true,
    stock: raw?.stock !== undefined ? parseNonNegInt(raw.stock, "Stock") : 0,
    lowStockThreshold:
      raw?.lowStockThreshold !== undefined
        ? parseNonNegInt(raw.lowStockThreshold, "Low-stock threshold")
        : 5,
  };
  // Baseline the low-stock alert debounce to the item's current level so a
  // product added already-low doesn't spuriously alert on its first sale.
  product.stockAlertLevel = stockLevel(product);
  return product;
}

// GET /api/sellers/me/products
async function listMyProducts(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const w = await User.findById(req.user.sub).select("products");
  res.json({ ok: true, products: w?.products ?? [] });
}

// POST /api/sellers/me/products — add one product, or many via { products: [] }
async function addProducts(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const incoming = Array.isArray(req.body?.products)
    ? req.body.products
    : [req.body];
  const isBulk = Array.isArray(req.body?.products);

  const w = await User.findById(req.user.sub);
  if (!w) throw new AppError(404, "User not found");

  for (const raw of incoming) {
    // sanitizeProduct throws AppError(400) on invalid input.
    const p = sanitizeProduct(raw);
    const exists = w.products.some((x) => x.jarSize === p.jarSize);
    if (exists) {
      if (isBulk) continue; // skip duplicates when seeding a batch
      throw new AppError(
        400,
        `You already have a ${p.jarSize}L item. Edit it instead.`
      );
    }
    w.products.push(p);
  }

  await w.save();
  res.status(201).json({ ok: true, products: w.products });
}

// PATCH /api/sellers/me/products/:jarSize — edit price/name/desc/active
async function updateProduct(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const size = parseInt(req.params.jarSize, 10);
  const w = await User.findById(req.user.sub);
  if (!w) throw new AppError(404, "User not found");

  const prod = w.products.find((p) => p.jarSize === size);
  if (!prod) throw new AppError(404, "Item not found");

  const { title, desc, price, active, trackStock, stock, lowStockThreshold } =
    req.body ?? {};
  if (title !== undefined) {
    const t = String(title).trim();
    if (!t) throw new AppError(400, "Name is required");
    prod.title = t;
  }
  if (desc !== undefined) prod.desc = String(desc).trim();
  if (price !== undefined) {
    const pr = Number(price);
    if (!Number.isFinite(pr) || pr < 0) {
      throw new AppError(400, "Price must be 0 or more");
    }
    prod.price = Math.round(pr);
  }
  if (active !== undefined) prod.active = !!active;
  // Stock tracking is seller-managed; this is the manual restock/adjust path.
  if (trackStock !== undefined) prod.trackStock = !!trackStock;
  if (stock !== undefined) prod.stock = parseNonNegInt(stock, "Stock");
  if (lowStockThreshold !== undefined) {
    prod.lowStockThreshold = parseNonNegInt(
      lowStockThreshold,
      "Low-stock threshold"
    );
  }

  // Keep the alert debounce in sync with the seller's manual change (restock
  // re-arms it, a manual drop marks it) — but never push here: the seller is
  // actively managing inventory and the low/out state is already shown in-app.
  prod.stockAlertLevel = stockLevel(prod);

  await w.save();
  res.json({ ok: true, products: w.products });
}

// DELETE /api/sellers/me/products/:jarSize
async function deleteProduct(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const size = parseInt(req.params.jarSize, 10);
  const w = await User.findById(req.user.sub);
  if (!w) throw new AppError(404, "User not found");

  const before = w.products.length;
  w.products = w.products.filter((p) => p.jarSize !== size);
  if (w.products.length === before) {
    throw new AppError(404, "Item not found");
  }

  await w.save();
  res.json({ ok: true, products: w.products });
}

// PATCH /api/sellers/me/payment — set the manual payment details customers
// use to pay this seller (UPI ID + uploaded QR image). Seller only.
async function updateMyPayment(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }

  const { upiId, paymentQr } = req.body ?? {};
  const update = {};

  if (upiId !== undefined) {
    const trimmed = String(upiId).trim();
    // Loose VPA check: something@handle, no spaces.
    if (trimmed && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
      throw new AppError(400, "Enter a valid UPI ID, e.g. name@bank");
    }
    update.upiId = trimmed || undefined;
  }

  if (paymentQr !== undefined) {
    if (paymentQr === null || paymentQr === "") {
      update.paymentQr = undefined; // allow clearing
    } else if (
      typeof paymentQr === "string" &&
      paymentQr.startsWith("data:image/")
    ) {
      update.paymentQr = paymentQr;
    } else {
      throw new AppError(400, "Invalid QR image");
    }
  }

  const w = await User.findByIdAndUpdate(
    req.user.sub,
    { $set: update },
    { new: true, runValidators: true }
  ).select("+paymentQr");

  res.json({
    ok: true,
    upiId: w.upiId ?? null,
    paymentQr: w.paymentQr ?? null,
  });
}

// PATCH /api/sellers/me/availability — configure scheduled-delivery hours.
// Seller only. Validates each provided field and $sets it via dot-notation so
// partial updates don't wipe the rest of the availability sub-doc.
async function updateMyAvailability(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }

  const body = req.body ?? {};
  const set = {};

  if (body.schedulingEnabled !== undefined) {
    set["availability.schedulingEnabled"] = !!body.schedulingEnabled;
  }

  let openMin = null;
  let closeMin = null;
  if (body.openTime !== undefined) {
    openMin = parseHHMM(body.openTime);
    if (openMin == null) throw new AppError(400, "openTime must be HH:MM");
    set["availability.openTime"] = String(body.openTime).trim();
  }
  if (body.closeTime !== undefined) {
    closeMin = parseHHMM(body.closeTime);
    if (closeMin == null) throw new AppError(400, "closeTime must be HH:MM");
    set["availability.closeTime"] = String(body.closeTime).trim();
  }
  if (openMin != null && closeMin != null && closeMin <= openMin) {
    throw new AppError(400, "Close time must be after open time");
  }

  if (body.slotMinutes !== undefined) {
    const m = Number(body.slotMinutes);
    if (!Number.isFinite(m) || m < 30 || m > 240) {
      throw new AppError(400, "Slot length must be between 30 and 240 minutes");
    }
    set["availability.slotMinutes"] = Math.round(m);
  }

  if (body.capacityPerSlot !== undefined) {
    const c = Number(body.capacityPerSlot);
    if (!Number.isFinite(c) || c < 0) {
      throw new AppError(400, "Jar capacity must be 0 (unlimited) or more");
    }
    set["availability.capacityPerSlot"] = Math.round(c);
  }

  if (body.daysOff !== undefined) {
    if (
      !Array.isArray(body.daysOff) ||
      body.daysOff.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
    ) {
      throw new AppError(400, "daysOff must be weekday indexes 0-6");
    }
    set["availability.daysOff"] = [...new Set(body.daysOff.map(Number))];
  }

  if (Object.keys(set).length === 0) {
    throw new AppError(400, "No availability fields to update");
  }

  const w = await User.findByIdAndUpdate(
    req.user.sub,
    { $set: set },
    { new: true, runValidators: true }
  );
  if (!w) throw new AppError(404, "User not found");
  res.json({ ok: true, availability: w.availability });
}

// PATCH /api/sellers/me/online — toggle online/offline (seller only)
async function setOnline(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const { isOnline } = req.body;
  const w = await User.findByIdAndUpdate(
    req.user.sub,
    { isOnline: !!isOnline },
    { new: true }
  );
  res.json({ ok: true, seller: publicSeller(w) });
}

// GET /api/sellers/me/stats — current seller's aggregate stats
async function getMyStats(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const sellerId = new mongoose.Types.ObjectId(req.user.sub);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startOfWeek = new Date();
  startOfWeek.setDate(startOfWeek.getDate() - 7);
  startOfWeek.setHours(0, 0, 0, 0);
  const startOfMonth = new Date();
  startOfMonth.setDate(startOfMonth.getDate() - 30);
  startOfMonth.setHours(0, 0, 0, 0);

  // Earnings = value of water sold (sum of subtotals): the seller keeps the
  // full bottle price and there's no delivery fee. Computed entirely in the DB
  // via one $facet so we never load whole order docs into memory. The windows
  // are nested (today ⊆ week ⊆ month), so a single $match on the widest (month)
  // range feeds all three branches; each branch just narrows + groups.
  const tally = [
    { $group: { _id: null, deliveries: { $sum: 1 }, earnings: { $sum: "$subtotal" } } },
  ];
  const [facet, pending] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          seller: sellerId,
          status: "delivered",
          updatedAt: { $gte: startOfMonth },
        },
      },
      {
        $facet: {
          today: [{ $match: { updatedAt: { $gte: startOfDay } } }, ...tally],
          week: [{ $match: { updatedAt: { $gte: startOfWeek } } }, ...tally],
          month: tally,
        },
      },
    ]),
    Order.countDocuments({
      seller: sellerId,
      status: { $in: ["pending", "accepted", "out_for_delivery"] },
    }),
  ]);

  // Each facet branch yields at most one grouped row (none when empty).
  const bucket = (rows) => ({
    deliveries: rows?.[0]?.deliveries ?? 0,
    earnings: rows?.[0]?.earnings ?? 0,
  });
  const f = facet[0] ?? {};

  res.json({
    ok: true,
    stats: {
      today: bucket(f.today),
      week: bucket(f.week),
      month: bucket(f.month),
      pending,
    },
  });
}

// ---- Payout history / monthly settlement statements (COD ledger) ----
// Asia/Kolkata is a fixed UTC+5:30 (no DST), so calendar grouping is stable.
const STATEMENT_TZ = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function monthLabel(year, month1) {
  return `${MONTH_NAMES[month1 - 1]} ${year}`;
}

// UTC [start, end) instants that bound the given 1-based IST calendar month.
function monthRangeUtc(year, month1) {
  const start = new Date(Date.UTC(year, month1 - 1, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month1, 1) - IST_OFFSET_MS);
  return { start, end };
}

// GET /api/sellers/me/statements — monthly earnings statements. Groups the
// seller's delivered orders into IST calendar months and sums the cash
// collected (order subtotals). Newest month first.
async function getStatements(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const sellerId = new mongoose.Types.ObjectId(req.user.sub);
  const rows = await Order.aggregate([
    { $match: { seller: sellerId, status: "delivered" } },
    {
      $group: {
        _id: {
          y: { $year: { date: "$updatedAt", timezone: STATEMENT_TZ } },
          m: { $month: { date: "$updatedAt", timezone: STATEMENT_TZ } },
        },
        deliveries: { $sum: 1 },
        earnings: { $sum: "$subtotal" },
      },
    },
    { $sort: { "_id.y": -1, "_id.m": -1 } },
  ]);

  const statements = rows.map((r) => ({
    period: `${r._id.y}-${String(r._id.m).padStart(2, "0")}`,
    label: monthLabel(r._id.y, r._id.m),
    deliveries: r.deliveries,
    earnings: r.earnings,
  }));

  res.json({ ok: true, statements });
}

// GET /api/sellers/me/statements/:period — one month's statement (period is
// "YYYY-MM"): totals plus the delivered orders that make it up.
async function getStatement(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const period = String(req.params.period || "");
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) {
    throw new AppError(400, "Invalid period. Use YYYY-MM.");
  }
  const year = parseInt(m[1], 10);
  const month1 = parseInt(m[2], 10);
  if (month1 < 1 || month1 > 12) {
    throw new AppError(400, "Invalid month. Use YYYY-MM.");
  }

  const { start, end } = monthRangeUtc(year, month1);
  const orders = await Order.find({
    seller: req.user.sub,
    status: "delivered",
    updatedAt: { $gte: start, $lt: end },
  })
    .populate("buyer", "name")
    .sort("-updatedAt");

  const lines = orders.map((o) => ({
    _id: o._id,
    subtotal: o.subtotal ?? 0,
    total: o.total ?? 0,
    updatedAt: o.updatedAt,
    buyerName: o.buyer?.name ?? "Customer",
  }));
  const earnings = lines.reduce((s, l) => s + l.subtotal, 0);

  res.json({
    ok: true,
    statement: {
      period,
      label: monthLabel(year, month1),
      deliveries: lines.length,
      earnings,
      orders: lines,
    },
  });
}

module.exports = {
  listSellers,
  getSeller,
  setOnline,
  getMyStats,
  getStatements,
  getStatement,
  updateMyPayment,
  updateMyAvailability,
  listMyProducts,
  addProducts,
  updateProduct,
  deleteProduct,
};
