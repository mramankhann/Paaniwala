const User = require("../models/User");
const Order = require("../models/Order");
const { CATALOG_LIST } = require("../constants/catalog");

function publicWaterman(w, extras = {}) {
  return {
    _id: w._id,
    name: w.name ?? "",
    businessName: w.businessName ?? w.name ?? "Waterman",
    phone: w.phone,
    businessAddress: w.businessAddress,
    location: w.location,
    isOnline: w.isOnline !== false,
    rating: w.rating ?? 5.0,
    deliveryCount: w.deliveryCount ?? 0,
    serviceRadiusKm: w.serviceRadiusKm ?? 5,
    upiId: w.upiId,
    ...extras,
  };
}

// GET /api/watermen?lat=&lng=&maxKm=
// If lat/lng are provided, returns watermen sorted by proximity with a
// `distanceKm` field. Otherwise falls back to a simple recency/rating sort.
async function listWatermen(req, res) {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const maxKm = parseFloat(req.query.maxKm);

    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

    if (hasCoords) {
      const pipeline = [
        {
          $geoNear: {
            near: { type: "Point", coordinates: [lng, lat] },
            distanceField: "distanceMeters",
            spherical: true,
            query: { role: "waterman", status: "active" },
            ...(Number.isFinite(maxKm)
              ? { maxDistance: maxKm * 1000 }
              : {}),
          },
        },
        { $limit: 50 },
        // QR images are large; never ship them in the nearby list.
        { $project: { paymentQr: 0 } },
      ];
      const results = await User.aggregate(pipeline);
      return res.json({
        ok: true,
        watermen: results.map((w) =>
          publicWaterman(w, {
            distanceKm: w.distanceMeters
              ? Math.round((w.distanceMeters / 1000) * 10) / 10
              : undefined,
          })
        ),
      });
    }

    // Fallback when student hasn't shared their location.
    const watermen = await User.find({ role: "waterman", status: "active" })
      .sort("-deliveryCount -rating")
      .limit(50);
    res.json({ ok: true, watermen: watermen.map((w) => publicWaterman(w)) });
  } catch (err) {
    console.error("listWatermen:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// Map a waterman's stored products to the public catalog shape. Falls back to
// the shared default catalog if the waterman hasn't set up their own items yet.
function watermanItems(w) {
  const all = w.products ?? [];
  // Only fall back to the shared catalog for watermen who never set up their
  // own products. If they have products but hid them all, show nothing.
  if (all.length === 0) return CATALOG_LIST;
  return all
    .filter((p) => p.active !== false)
    .sort((a, b) => b.jarSize - a.jarSize)
    .map((p) => ({
      jarSize: p.jarSize,
      title: p.title,
      desc: p.desc ?? "",
      price: p.price,
    }));
}

// GET /api/watermen/:id — single waterman + catalog (+ payment details so the
// student can pay the waterman directly via their UPI ID / QR).
async function getWaterman(req, res) {
  try {
    const w = await User.findOne({
      _id: req.params.id,
      role: "waterman",
    }).select("+paymentQr");
    if (!w) return res.status(404).json({ ok: false, error: "Waterman not found" });
    res.json({
      ok: true,
      waterman: publicWaterman(w, {
        items: watermanItems(w),
        paymentQr: w.paymentQr ?? null,
      }),
    });
  } catch (err) {
    console.error("getWaterman:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// ── Per-waterman product management ──────────────────────────────────────────

function sanitizeProduct(raw) {
  const jarSize = parseInt(raw?.jarSize, 10);
  if (!Number.isFinite(jarSize) || jarSize <= 0) {
    throw new Error("Size (in litres) must be a positive number");
  }
  const title = String(raw?.title ?? "").trim();
  if (!title) throw new Error("Name is required");
  const price = Number(raw?.price);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Price must be 0 or more");
  }
  return {
    jarSize,
    title,
    desc: raw?.desc ? String(raw.desc).trim() : "",
    price: Math.round(price),
    active: raw?.active !== false,
  };
}

// GET /api/watermen/me/products
async function listMyProducts(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const w = await User.findById(req.user.sub).select("products");
    res.json({ ok: true, products: w?.products ?? [] });
  } catch (err) {
    console.error("listMyProducts:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// POST /api/watermen/me/products — add one product, or many via { products: [] }
async function addProducts(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const incoming = Array.isArray(req.body?.products)
      ? req.body.products
      : [req.body];
    const isBulk = Array.isArray(req.body?.products);

    const w = await User.findById(req.user.sub);
    if (!w) return res.status(404).json({ ok: false, error: "User not found" });

    for (const raw of incoming) {
      let p;
      try {
        p = sanitizeProduct(raw);
      } catch (e) {
        return res.status(400).json({ ok: false, error: e.message });
      }
      const exists = w.products.some((x) => x.jarSize === p.jarSize);
      if (exists) {
        if (isBulk) continue; // skip duplicates when seeding a batch
        return res.status(400).json({
          ok: false,
          error: `You already have a ${p.jarSize}L item. Edit it instead.`,
        });
      }
      w.products.push(p);
    }

    await w.save();
    res.status(201).json({ ok: true, products: w.products });
  } catch (err) {
    console.error("addProducts:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// PATCH /api/watermen/me/products/:jarSize — edit price/name/desc/active
async function updateProduct(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const size = parseInt(req.params.jarSize, 10);
    const w = await User.findById(req.user.sub);
    if (!w) return res.status(404).json({ ok: false, error: "User not found" });

    const prod = w.products.find((p) => p.jarSize === size);
    if (!prod) return res.status(404).json({ ok: false, error: "Item not found" });

    const { title, desc, price, active } = req.body ?? {};
    if (title !== undefined) {
      const t = String(title).trim();
      if (!t) return res.status(400).json({ ok: false, error: "Name is required" });
      prod.title = t;
    }
    if (desc !== undefined) prod.desc = String(desc).trim();
    if (price !== undefined) {
      const pr = Number(price);
      if (!Number.isFinite(pr) || pr < 0) {
        return res.status(400).json({ ok: false, error: "Price must be 0 or more" });
      }
      prod.price = Math.round(pr);
    }
    if (active !== undefined) prod.active = !!active;

    await w.save();
    res.json({ ok: true, products: w.products });
  } catch (err) {
    console.error("updateProduct:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// DELETE /api/watermen/me/products/:jarSize
async function deleteProduct(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const size = parseInt(req.params.jarSize, 10);
    const w = await User.findById(req.user.sub);
    if (!w) return res.status(404).json({ ok: false, error: "User not found" });

    const before = w.products.length;
    w.products = w.products.filter((p) => p.jarSize !== size);
    if (w.products.length === before) {
      return res.status(404).json({ ok: false, error: "Item not found" });
    }

    await w.save();
    res.json({ ok: true, products: w.products });
  } catch (err) {
    console.error("deleteProduct:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// PATCH /api/watermen/me/payment — set the manual payment details customers
// use to pay this waterman (UPI ID + uploaded QR image). Waterman only.
async function updateMyPayment(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }

    const { upiId, paymentQr } = req.body ?? {};
    const update = {};

    if (upiId !== undefined) {
      const trimmed = String(upiId).trim();
      // Loose VPA check: something@handle, no spaces.
      if (trimmed && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
        return res
          .status(400)
          .json({ ok: false, error: "Enter a valid UPI ID, e.g. name@bank" });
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
        return res
          .status(400)
          .json({ ok: false, error: "Invalid QR image" });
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
  } catch (err) {
    console.error("updateMyPayment:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// PATCH /api/watermen/me/online — toggle online/offline (waterman only)
async function setOnline(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const { isOnline } = req.body;
    const w = await User.findByIdAndUpdate(
      req.user.sub,
      { isOnline: !!isOnline },
      { new: true }
    );
    res.json({ ok: true, waterman: publicWaterman(w) });
  } catch (err) {
    console.error("setOnline:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

// GET /api/watermen/me/stats — current waterman's aggregate stats
async function getMyStats(req, res) {
  try {
    if (req.user.role !== "waterman") {
      return res.status(403).json({ ok: false, error: "Watermen only" });
    }
    const watermanId = req.user.sub;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - 7);
    startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date();
    startOfMonth.setDate(startOfMonth.getDate() - 30);
    startOfMonth.setHours(0, 0, 0, 0);

    const [todayDelivered, weekDelivered, monthDelivered, pending] = await Promise.all([
      Order.find({ waterman: watermanId, status: "delivered", updatedAt: { $gte: startOfDay } }),
      Order.find({ waterman: watermanId, status: "delivered", updatedAt: { $gte: startOfWeek } }),
      Order.find({ waterman: watermanId, status: "delivered", updatedAt: { $gte: startOfMonth } }),
      Order.countDocuments({ waterman: watermanId, status: { $in: ["pending", "accepted", "out_for_delivery"] } }),
    ]);

    // Earnings = the value of the water sold (sum of order subtotals), since
    // the waterman is paid the full bottle price and there's no delivery fee.
    const sumSales = (orders) => orders.reduce((s, o) => s + (o.subtotal ?? 0), 0);

    res.json({
      ok: true,
      stats: {
        today: { deliveries: todayDelivered.length, earnings: sumSales(todayDelivered) },
        week:  { deliveries: weekDelivered.length,  earnings: sumSales(weekDelivered)  },
        month: { deliveries: monthDelivered.length, earnings: sumSales(monthDelivered) },
        pending,
      },
    });
  } catch (err) {
    console.error("getMyStats:", err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  }
}

module.exports = {
  listWatermen,
  getWaterman,
  setOnline,
  getMyStats,
  updateMyPayment,
  listMyProducts,
  addProducts,
  updateProduct,
  deleteProduct,
};
