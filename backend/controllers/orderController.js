const Order = require("../models/Order");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const notify = require("../services/notify");
const { generateSlots } = require("../utils/slots");
const { stockLevel } = require("../utils/stock");
const { DELIVERY_FEE } = require("../constants/catalog");
const { checkServiceRadius } = require("../utils/geo");
const {
  outstandingJars,
  jarBalancesByCounterparty,
} = require("../utils/jars");
const {
  bookedJarsBySlot,
  bookedJarsForSlot,
} = require("../utils/slotCapacity");

// Status transitions allowed per role
// buyer   : pending -> cancelled
// seller  : pending -> accepted | declined
//           accepted -> out_for_delivery | cancelled
//           out_for_delivery -> delivered
const TRANSITIONS = {
  buyer: {
    pending: ["cancelled"],
  },
  seller: {
    pending: ["accepted", "declined"],
    accepted: ["out_for_delivery", "cancelled"],
    out_for_delivery: ["delivered"],
  },
};

// Resolve requested items against the seller's live catalog. The server is
// the source of truth for prices, so we never trust client-sent amounts, and
// only items the seller has actually listed can be ordered — nothing is
// assumed on their behalf. With { skipMissing } (reorder), items the seller no
// longer sells are dropped instead of throwing — the caller checks for an
// empty result.
function resolveItems(seller, items, { skipMissing = false } = {}) {
  const ownProducts = (seller.products ?? []).filter((p) => p.active !== false);
  if (ownProducts.length === 0 && !skipMissing) {
    throw new AppError(400, "This seller has no items available right now");
  }

  const resolved = [];
  // Tracked-stock quantities to decrement, merged by jarSize so duplicate line
  // items never produce conflicting array-filter updates in reserveStock().
  const decrementMap = new Map();

  for (const it of items) {
    const size = parseInt(it.jarSize, 10);
    const product = ownProducts.find((p) => p.jarSize === size);
    if (!product) {
      if (skipMissing) continue;
      throw new AppError(400, `Unknown item: ${it.jarSize}L`);
    }
    let quantity = Math.max(1, parseInt(it.quantity, 10) || 1);

    // Advisory stock pre-check for tracked items — gives a specific error up
    // front and lets reorder drop/cap unavailable items. The AUTHORITATIVE
    // oversell guard is the atomic decrement in reserveStock(); this read can
    // go stale under concurrency. Untracked/catalog items are unlimited.
    if (product.trackStock) {
      const stock = Number(product.stock) || 0;
      if (stock <= 0) {
        if (skipMissing) continue; // reorder: drop unavailable items
        throw new AppError(400, `${product.title} is out of stock`);
      }
      if (quantity > stock) {
        if (skipMissing) {
          quantity = stock; // reorder: cap to what's available
        } else {
          throw new AppError(400, `Only ${stock} left for ${product.title}`);
        }
      }
    }

    resolved.push({
      jarSize: product.jarSize,
      title: product.title,
      quantity,
      pricePerJar: product.price,
    });

    if (product.trackStock) {
      const prev = decrementMap.get(product.jarSize);
      decrementMap.set(product.jarSize, {
        jarSize: product.jarSize,
        title: product.title,
        quantity: (prev?.quantity ?? 0) + quantity,
      });
    }
  }

  return { items: resolved, decrements: [...decrementMap.values()] };
}

// ── Stock reservation (oversell guard) ───────────────────────────────────────
// A seller's products are embedded in their single User document, so we reserve
// stock with ONE atomic conditional update rather than a multi-document
// transaction — MongoDB only supports those on a replica set, not the
// standalone mongod used in dev. The $elemMatch guards make the whole write
// conditional on EVERY tracked item still having enough stock, so two
// simultaneous orders can't drive the same item below zero (no oversell).
// `decrements` is [{ jarSize, quantity, title? }] for tracked items only,
// already merged by jarSize.

async function reserveStock(sellerId, decrements) {
  if (!decrements || decrements.length === 0) return null;

  const inc = {};
  const arrayFilters = decrements.map((d, i) => {
    inc[`products.$[p${i}].stock`] = -d.quantity;
    return { [`p${i}.jarSize`]: d.jarSize };
  });
  const filter = {
    _id: sellerId,
    $and: decrements.map((d) => ({
      products: {
        $elemMatch: { jarSize: d.jarSize, stock: { $gte: d.quantity } },
      },
    })),
  };

  // Return the updated doc so the caller can run the low-stock check off the
  // fresh (post-decrement) product counts without a second read. null ⇒ the
  // guard rejected: at least one item no longer has enough stock. Nothing was
  // decremented (single atomic write), so just report it.
  const updated = await User.findOneAndUpdate(
    filter,
    { $inc: inc },
    { arrayFilters, new: true, projection: { products: 1 } }
  );
  if (!updated) {
    throw await insufficientStockError(sellerId, decrements);
  }
  return updated;
}

async function releaseStock(sellerId, decrements) {
  if (!decrements || decrements.length === 0) return;

  const inc = {};
  const set = {};
  const arrayFilters = decrements.map((d, i) => {
    inc[`products.$[p${i}].stock`] = d.quantity; // add back
    // Re-arm the low-stock debounce: after stock comes back the next crossing
    // (from a future sale) should alert again.
    set[`products.$[p${i}].stockAlertLevel`] = 0;
    return { [`p${i}.jarSize`]: d.jarSize };
  });
  try {
    await User.updateOne(
      { _id: sellerId },
      { $inc: inc, $set: set },
      { arrayFilters }
    );
  } catch (err) {
    // Best-effort: e.g. a since-deleted product can't be restored. Never block
    // a cancellation/decline on giving stock back.
    console.error("releaseStock failed:", err);
  }
}

// After a sale decrements tracked stock, alert the seller the first time an
// item crosses into "low" (≤ threshold) or "out" (0). Debounced via the stored
// stockAlertLevel: we only fire when the level worsens, and the conditional
// $set means concurrent sales alert at most once per crossing. `products` is
// the fresh (post-decrement) list returned by reserveStock. Best-effort and
// fire-and-forget — never blocks or fails order placement.
async function alertLowStock(sellerId, products, decrements) {
  for (const d of decrements) {
    const product = (products || []).find((p) => p.jarSize === d.jarSize);
    if (!product) continue;

    const level = stockLevel(product);
    if (level <= (Number(product.stockAlertLevel) || 0)) continue; // not worse

    // Only the write that actually raises the stored level "wins" the crossing,
    // so exactly one alert goes out even under concurrent orders.
    const res = await User.updateOne(
      {
        _id: sellerId,
        products: {
          $elemMatch: { jarSize: d.jarSize, stockAlertLevel: { $lt: level } },
        },
      },
      { $set: { "products.$.stockAlertLevel": level } }
    );
    if (res.modifiedCount !== 1) continue; // lost the race / already alerted

    const out = level === 2;
    await notify.notifyUser(sellerId, {
      event: "inventory:low-stock",
      payload: {
        jarSize: product.jarSize,
        title: product.title,
        stock: product.stock,
        level,
      },
      push: {
        title: out ? "Out of stock" : "Running low",
        body: out
          ? `${product.title} is out of stock. Restock to keep receiving orders.`
          : `${product.title} is running low — only ${product.stock} left. Time to restock.`,
        data: { url: "/(seller)/inventory" },
      },
    });
  }
}

// After the atomic guard rejects, re-read the seller to name the short item in
// a friendly message (worth one extra read since this is the error path).
async function insufficientStockError(sellerId, decrements) {
  const seller = await User.findById(sellerId).select("products").lean();
  const products = seller?.products ?? [];
  for (const d of decrements) {
    const p = products.find((x) => x.jarSize === d.jarSize);
    const have = Number(p?.stock) || 0;
    if (!p || have < d.quantity) {
      const name = d.title || p?.title || `${d.jarSize}L`;
      return new AppError(
        409,
        have <= 0
          ? `${name} just went out of stock. Please remove it and try again.`
          : `Only ${have} left for ${name}. Please adjust your order.`
      );
    }
  }
  return new AppError(409, "Some items just went out of stock. Please try again.");
}

// Validate a buyer's requested delivery slot against freshly-generated slots
// (never trusting client times) + per-slot jar capacity. `jarCount` is the
// authoritative quantity from resolveItems. Returns the concrete
// { start, end, label } to persist, or throws an AppError(400) that names
// the next window that can fit the order when one exists.
async function resolveScheduledSlot(seller, slot, jarCount) {
  if (!seller.availability?.schedulingEnabled) {
    throw new AppError(400, "This seller isn't accepting scheduled orders");
  }
  if (!slot?.start) {
    throw new AppError(400, "Pick a delivery time slot");
  }
  const requestedStart = new Date(slot.start);
  if (Number.isNaN(requestedStart.getTime())) {
    throw new AppError(400, "Invalid delivery slot");
  }

  const slots = generateSlots(seller.availability);
  const match = slots.find(
    (s) => new Date(s.start).getTime() === requestedStart.getTime()
  );
  if (!match) {
    throw new AppError(400, "That delivery slot is no longer available");
  }

  const capacity = Number(seller.availability?.capacityPerSlot) || 0;
  const jarsNeeded = Math.max(1, Number(jarCount) || 0);

  if (capacity > 0) {
    const earliest = new Date(slots[0]?.start ?? match.start);
    const bookedByStart = await bookedJarsBySlot(seller._id, earliest);
    const booked = bookedByStart.get(match.start) ?? 0;
    const remaining = Math.max(0, capacity - booked);

    if (jarsNeeded > remaining) {
      // Suggest the earliest later slot that still has room for this cart.
      const next = slots.find((s) => {
        if (new Date(s.start).getTime() <= requestedStart.getTime()) return false;
        const left = Math.max(0, capacity - (bookedByStart.get(s.start) ?? 0));
        return jarsNeeded <= left;
      });

      let message;
      if (remaining <= 0) {
        message = next
          ? `That delivery slot is fully booked. Next available: ${next.label}.`
          : "That delivery slot is fully booked";
      } else {
        message = next
          ? `This window only has ${remaining} jar${remaining === 1 ? "" : "s"} left. Next available: ${next.label}.`
          : `This window only has ${remaining} jar${remaining === 1 ? "" : "s"} left. Please reduce your order or pick another time.`;
      }
      throw new AppError(400, message);
    }
  }

  return {
    start: new Date(match.start),
    end: new Date(match.end),
    label: match.label,
  };
}

// POST /api/orders  — buyer places an order (ASAP or scheduled)
async function createOrder(req, res) {
  if (req.user.role !== "buyer") {
    throw new AppError(403, "Buyers only");
  }

  const { sellerId, items, address, deliveryType, slot } = req.body;

  if (!sellerId || !Array.isArray(items) || items.length === 0 || !address) {
    throw new AppError(400, "sellerId, items[], address are required");
  }

  const seller = await User.findOne({ _id: sellerId, role: "seller", status: "active" });
  if (!seller) {
    throw new AppError(404, "Seller not found");
  }

  // Enforce seller delivery radius when both parties have GPS on file.
  const buyer = await User.findById(req.user.sub).select("location");
  const radiusCheck = checkServiceRadius(buyer?.location, seller);
  if (!radiusCheck.ok) {
    throw new AppError(400, radiusCheck.message);
  }

  const schedulingOn = !!seller.availability?.schedulingEnabled;
  const type = deliveryType === "scheduled" ? "scheduled" : "asap";

  // When the seller turns scheduling on, ASAP is disabled so every order
  // lands in a capacity-tracked window and can't bypass the jar limit.
  if (schedulingOn && type === "asap") {
    throw new AppError(
      400,
      "This seller only accepts scheduled deliveries — please pick a delivery slot."
    );
  }
  if (!schedulingOn && type === "asap" && seller.isOnline === false) {
    // ASAP requires the seller online right now. Treat undefined isOnline as
    // online (legacy accounts pre-feature).
    throw new AppError(400, "Seller is currently offline");
  }

  // Resolve catalog first so jar capacity checks use authoritative quantities
  // (never the client-sent counts), and so a slot rejection never leaves
  // reserved stock hanging.
  const { items: resolved, decrements } = resolveItems(seller, items);
  const jarCount = resolved.reduce((s, i) => s + i.quantity, 0);
  const subtotal = resolved.reduce((s, i) => s + i.pricePerJar * i.quantity, 0);
  const total = subtotal + DELIVERY_FEE;

  let scheduledSlot;
  if (type === "scheduled") {
    // Scheduled orders are allowed even when the seller is currently offline,
    // as long as scheduling is enabled and the chosen slot is valid.
    scheduledSlot = await resolveScheduledSlot(seller, slot, jarCount);
  }

  // Cash on delivery only — payment is collected at the doorstep.
  const method = "cod";

  // Reserve tracked stock atomically before creating the order so two
  // simultaneous orders can't oversell the same item (throws 409 if short).
  const stockDoc = await reserveStock(seller._id, decrements);

  // Re-check jar capacity right before create so two buyers racing for the
  // last jars in a window can't both slip through the earlier count.
  if (scheduledSlot) {
    const capacity = Number(seller.availability?.capacityPerSlot) || 0;
    if (capacity > 0) {
      const booked = await bookedJarsForSlot(seller._id, scheduledSlot.start);
      if (booked + jarCount > capacity) {
        await releaseStock(seller._id, decrements);
        const left = Math.max(0, capacity - booked);
        throw new AppError(
          400,
          left <= 0
            ? "That delivery slot is fully booked"
            : `This window only has ${left} jar${left === 1 ? "" : "s"} left. Please reduce your order or pick another time.`
        );
      }
    }
  }

  let order;
  try {
    order = await Order.create({
      buyer: req.user.sub,
      seller: seller._id,
      items: resolved,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      total,
      address,
      paymentMethod: method,
      paymentStatus: "pending",
      status: "pending",
      deliveryType: type,
      ...(scheduledSlot ? { scheduledSlot } : {}),
      stockReserved: decrements.map((d) => ({
        jarSize: d.jarSize,
        quantity: d.quantity,
      })),
      timeline: [{ status: "pending", at: new Date() }],
    });
  } catch (err) {
    // Order didn't persist — give the reserved stock back before bubbling up.
    await releaseStock(seller._id, decrements);
    throw err;
  }

  const populated = await order.populate("buyer seller", "name phone avatar");
  res.status(201).json({ ok: true, order: populated });

  // Best-effort real-time nudge to the seller (never blocks the response).
  notify
    .notifyUser(seller._id, {
      event: "order:new",
      payload: populated,
      push: {
        title: type === "scheduled" ? "New scheduled order" : "New order received",
        body:
          type === "scheduled" && scheduledSlot
            ? `${populated.buyer?.name ?? "A buyer"} scheduled an order (${scheduledSlot.label})`
            : `${populated.buyer?.name ?? "A buyer"} placed an order`,
        data: { orderId: String(order._id), url: "/(seller)/order-detail" },
      },
    })
    .catch((err) => console.error("notify order:new failed:", err));

  // Fire-and-forget: alert the seller if this sale pushed a tracked item into a
  // worse stock level (debounced inside alertLowStock).
  alertLowStock(seller._id, stockDoc?.products, decrements).catch((err) =>
    console.error("alertLowStock failed:", err)
  );
}

// POST /api/orders/:id/reorder  — buyer re-places a past order instantly
// (ASAP) at current prices. Items the seller no longer sells are dropped;
// requires the seller to be online (suggest scheduling otherwise).
async function reorderOrder(req, res) {
  if (req.user.role !== "buyer") {
    throw new AppError(403, "Buyers only");
  }

  const past = await Order.findById(req.params.id);
  if (!past) throw new AppError(404, "Order not found");
  if (past.buyer.toString() !== req.user.sub) {
    throw new AppError(403, "Not your order");
  }

  const seller = await User.findOne({
    _id: past.seller,
    role: "seller",
    status: "active",
  });
  if (!seller) throw new AppError(404, "This seller is no longer available");
  if (seller.availability?.schedulingEnabled) {
    throw new AppError(
      400,
      "This seller only accepts scheduled deliveries — please pick a delivery slot."
    );
  }
  if (seller.isOnline === false) {
    throw new AppError(
      400,
      "Seller is currently offline. Try scheduling instead."
    );
  }

  const buyer = await User.findById(req.user.sub).select("location");
  const radiusCheck = checkServiceRadius(buyer?.location, seller);
  if (!radiusCheck.ok) {
    throw new AppError(400, radiusCheck.message);
  }

  const { items: resolved, decrements } = resolveItems(seller, past.items, {
    skipMissing: true,
  });
  if (resolved.length === 0) {
    throw new AppError(400, "None of these items are available anymore");
  }

  const subtotal = resolved.reduce((s, i) => s + i.pricePerJar * i.quantity, 0);
  const total = subtotal + DELIVERY_FEE;

  // Reserve tracked stock atomically (oversell guard); throws 409 if short.
  const stockDoc = await reserveStock(seller._id, decrements);

  let order;
  try {
    order = await Order.create({
      buyer: req.user.sub,
      seller: seller._id,
      items: resolved,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      total,
      address: past.address,
      paymentMethod: "cod",
      paymentStatus: "pending",
      status: "pending",
      deliveryType: "asap",
      stockReserved: decrements.map((d) => ({
        jarSize: d.jarSize,
        quantity: d.quantity,
      })),
      timeline: [{ status: "pending", at: new Date() }],
    });
  } catch (err) {
    await releaseStock(seller._id, decrements);
    throw err;
  }

  const populated = await order.populate("buyer seller", "name phone avatar");
  res.status(201).json({ ok: true, order: populated });

  notify
    .notifyUser(seller._id, {
      event: "order:new",
      payload: populated,
      push: {
        title: "New order received",
        body: `${populated.buyer?.name ?? "A buyer"} placed an order`,
        data: { orderId: String(order._id), url: "/(seller)/order-detail" },
      },
    })
    .catch((err) => console.error("notify reorder order:new failed:", err));

  // Fire-and-forget: alert the seller if this sale pushed a tracked item into a
  // worse stock level (debounced inside alertLowStock).
  alertLowStock(seller._id, stockDoc?.products, decrements).catch((err) =>
    console.error("alertLowStock failed:", err)
  );
}

// GET /api/orders/mine  — current user's orders (buyer or seller view)
async function listMyOrders(req, res) {
  const filter =
    req.user.role === "buyer"
      ? { buyer: req.user.sub }
      : { seller: req.user.sub };

  const orders = await Order.find(filter)
    .populate("buyer", "name phone avatar")
    .populate("seller", "name phone businessName rating avatar")
    .sort("-createdAt")
    .limit(100);
  res.json({ ok: true, orders });
}

// GET /api/orders/incoming  — seller: new pending orders to triage
async function listIncoming(req, res) {
  if (req.user.role !== "seller") {
    throw new AppError(403, "Sellers only");
  }
  const orders = await Order.find({
    seller: req.user.sub,
    status: "pending",
  })
    .populate("buyer", "name phone avatar")
    .sort("-createdAt");
  res.json({ ok: true, orders });
}

// GET /api/orders/:id
async function getOrder(req, res) {
  const order = await Order.findById(req.params.id)
    .populate("buyer", "name phone location avatar")
    .populate(
      "seller",
      "name phone businessName rating reviewCount deliveryCount location avatar"
    );
  if (!order) throw new AppError(404, "Order not found");

  const participants = [
    order.buyer?._id?.toString(),
    order.seller?._id?.toString(),
  ];
  if (!participants.includes(req.user.sub)) {
    throw new AppError(403, "Not your order");
  }

  res.json({ ok: true, order });
}


// PATCH /api/orders/:id/status  — accept/decline/deliver/cancel
async function updateStatus(req, res) {
  const { status: nextStatus } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw new AppError(404, "Order not found");

  // Role-based participant check
  const isBuyer = order.buyer.toString() === req.user.sub;
  const isSeller = order.seller.toString() === req.user.sub;
  if (!isBuyer && !isSeller) {
    throw new AppError(403, "Not your order");
  }

  const role = isBuyer ? "buyer" : "seller";
  const allowed = TRANSITIONS[role]?.[order.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      400,
      `Cannot move ${order.status} → ${nextStatus} as ${role}`
    );
  }

  order.status = nextStatus;
  order.timeline.push({ status: nextStatus, at: new Date() });

  // On delivered: payment is collected at the doorstep regardless of method
  // (COD/UPI/QR all settle in person in v1).
  if (nextStatus === "delivered") {
    order.paymentStatus = "paid";

    // Optionally record empty jars collected at the doorstep. Cap at the
    // buyer's outstanding jars from PREVIOUS deliveries (this order's own jars
    // aren't returnable at the same moment they're handed over). Computed
    // before save() so this order still counts as its pre-delivered state.
    if (req.body.jarsReturned !== undefined) {
      const n = Number(req.body.jarsReturned);
      if (!Number.isInteger(n) || n < 0) {
        throw new AppError(400, "jarsReturned must be a non-negative integer");
      }
      const outstanding = await outstandingJars(order.seller, order.buyer);
      if (n > outstanding) {
        throw new AppError(
          400,
          `Buyer only has ${outstanding} empty jar(s) to return`
        );
      }
      order.jarsReturned = n;
    }

    await User.findByIdAndUpdate(order.seller, {
      $inc: { deliveryCount: 1 },
    });
  }

  await order.save();

  // Return reserved stock to the seller's inventory when an order is called off
  // (buyer cancel, or seller decline/cancel). Terminal statuses can't transition
  // again (see TRANSITIONS), so this runs at most once per order. Best-effort.
  if (
    (nextStatus === "cancelled" || nextStatus === "declined") &&
    order.stockReserved?.length
  ) {
    await releaseStock(order.seller, order.stockReserved);
  }

  const populated = await order.populate([
    { path: "buyer", select: "name phone avatar" },
    { path: "seller", select: "name phone businessName rating avatar" },
  ]);
  res.json({ ok: true, order: populated });

  // Real-time fan-out: emit order:update to BOTH parties so any open app
  // refetches, and push only to the counterparty (the side that didn't act).
  const data = { orderId: String(order._id) };
  // Buyer-facing copy for each seller-driven status change.
  const BUYER_PUSH = {
    accepted: { title: "Order accepted", body: "Your seller accepted the order." },
    declined: { title: "Order declined", body: "Your seller couldn't take this order." },
    out_for_delivery: { title: "Out for delivery", body: "Your water is on the way!" },
    delivered: { title: "Delivered", body: "Your order was delivered. Enjoy!" },
    cancelled: { title: "Order cancelled", body: "Your order was cancelled." },
  };

  notify
    .notifyUser(populated.buyer._id, {
      event: "order:update",
      payload: populated,
      // Push the buyer only when the seller drove the change.
      push:
        isSeller && BUYER_PUSH[nextStatus]
          ? { ...BUYER_PUSH[nextStatus], data: { ...data, url: "/(buyer)/order-detail" } }
          : undefined,
    })
    .catch((err) => console.error("notify order:update (buyer) failed:", err));

  notify
    .notifyUser(populated.seller._id, {
      event: "order:update",
      payload: populated,
      // Push the seller only when the buyer cancelled.
      push:
        isBuyer && nextStatus === "cancelled"
          ? {
              title: "Order cancelled",
              body: `${populated.buyer?.name ?? "A buyer"} cancelled their order.`,
              data: { ...data, url: "/(seller)/order-detail" },
            }
          : undefined,
    })
    .catch((err) => console.error("notify order:update (seller) failed:", err));
}

// GET /api/orders/jar-balances  — outstanding empty jars grouped by
// counterparty. Buyer view: how many jars they owe each seller. Seller view:
// how many each buyer still holds. Zero balances are omitted.
async function jarBalances(req, res) {
  const rows = await jarBalancesByCounterparty(
    req.user.sub,
    req.user.role === "buyer"
  );

  const users = await User.find({
    _id: { $in: rows.map((r) => r.userId) },
  }).select("name businessName");
  const byId = new Map(users.map((u) => [String(u._id), u]));

  const balances = rows.map((r) => {
    const u = byId.get(r.userId);
    return {
      user: {
        _id: r.userId,
        name: u?.name,
        businessName: u?.businessName,
      },
      outstanding: r.outstanding,
    };
  });
  const total = balances.reduce((s, b) => s + b.outstanding, 0);

  res.json({ ok: true, balances, total });
}

module.exports = {
  createOrder,
  reorderOrder,
  listMyOrders,
  listIncoming,
  getOrder,
  updateStatus,
  jarBalances,
};
