const Pickup = require("../models/Pickup");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const notify = require("../services/notify");
const { outstandingJars } = require("../utils/jars");

// Who may move a pickup where. The buyer can call it off right up until the
// seller has collected; the seller drives everything else.
// buyer  : pending|accepted -> cancelled
// seller : pending          -> accepted | declined
//          accepted         -> completed | cancelled
const TRANSITIONS = {
  buyer: {
    pending: ["cancelled"],
    accepted: ["cancelled"],
  },
  seller: {
    pending: ["accepted", "declined"],
    accepted: ["completed", "cancelled"],
  },
};

// Statuses that still count as "in play" — a buyer can't stack a second
// request on the same seller while one of these is open.
const ACTIVE = ["pending", "accepted"];

const POPULATE = [
  { path: "buyer", select: "name phone avatar" },
  { path: "seller", select: "name phone businessName avatar" },
];

// POST /api/pickups — buyer asks a seller to come collect their empty jars.
async function createPickup(req, res) {
  if (req.user.role !== "buyer") throw new AppError(403, "Buyers only");

  const { sellerId, address, jars, note } = req.body ?? {};
  if (!sellerId || !address) {
    throw new AppError(400, "sellerId and address are required");
  }

  const seller = await User.findOne({
    _id: sellerId,
    role: "seller",
    status: "active",
  });
  if (!seller) throw new AppError(404, "Seller not found");

  const existing = await Pickup.findOne({
    buyer: req.user.sub,
    seller: sellerId,
    status: { $in: ACTIVE },
  });
  if (existing) {
    throw new AppError(
      400,
      "You already have a pickup request with this seller"
    );
  }

  const outstanding = await outstandingJars(sellerId, req.user.sub);
  if (outstanding <= 0) {
    throw new AppError(400, "You have no empty jars to return to this seller");
  }

  // Default to handing back everything they hold; never accept more than that.
  const requested = jars === undefined ? outstanding : Number(jars);
  if (!Number.isInteger(requested) || requested < 1) {
    throw new AppError(400, "jars must be a whole number of 1 or more");
  }
  if (requested > outstanding) {
    throw new AppError(
      400,
      `You only hold ${outstanding} empty jar(s) from this seller`
    );
  }

  const pickup = await Pickup.create({
    buyer: req.user.sub,
    seller: sellerId,
    address: String(address).trim(),
    jarsRequested: requested,
    note: note ? String(note).trim() : "",
    status: "pending",
    timeline: [{ status: "pending", at: new Date() }],
  });

  const populated = await pickup.populate(POPULATE);
  res.status(201).json({ ok: true, pickup: populated });

  notify
    .notifyUser(sellerId, {
      event: "pickup:new",
      payload: populated,
      push: {
        title: "Empty jar pickup requested",
        body: `${populated.buyer?.name ?? "A buyer"} wants to return ${requested} empty jar(s).`,
        data: { pickupId: String(pickup._id), url: "/(seller)/jar-pickups" },
      },
    })
    .catch((err) => console.error("notify pickup:new failed:", err));
}

// GET /api/pickups/mine — buyer's own requests, newest first.
async function listMyPickups(req, res) {
  if (req.user.role !== "buyer") throw new AppError(403, "Buyers only");
  const pickups = await Pickup.find({ buyer: req.user.sub })
    .populate(POPULATE)
    .sort("-createdAt")
    .limit(50);
  res.json({ ok: true, pickups });
}

// GET /api/pickups/incoming — seller's open requests (pending + accepted).
async function listIncomingPickups(req, res) {
  if (req.user.role !== "seller") throw new AppError(403, "Sellers only");
  const pickups = await Pickup.find({
    seller: req.user.sub,
    status: { $in: ACTIVE },
  })
    .populate(POPULATE)
    .sort("-createdAt")
    .limit(50);
  res.json({ ok: true, pickups });
}

// PATCH /api/pickups/:id/status — advance a request. Completing it is what
// actually settles the jars: the seller reports how many they collected and
// utils/jars.js subtracts that from the buyer's balance.
async function updatePickupStatus(req, res) {
  const { status: nextStatus, jarsCollected } = req.body ?? {};

  const pickup = await Pickup.findById(req.params.id);
  if (!pickup) throw new AppError(404, "Pickup request not found");

  const isBuyer = String(pickup.buyer) === req.user.sub;
  const isSeller = String(pickup.seller) === req.user.sub;
  if (!isBuyer && !isSeller) throw new AppError(403, "Not your pickup request");

  const allowed = TRANSITIONS[isBuyer ? "buyer" : "seller"][pickup.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      400,
      `Cannot change a ${pickup.status} request to ${nextStatus}`
    );
  }

  if (nextStatus === "completed") {
    // Cap at what the buyer actually still holds, recomputed now: a regular
    // delivery may have collected some of these jars since the request was
    // made. Computed before save() so this pickup doesn't count against itself.
    const outstanding = await outstandingJars(pickup.seller, pickup.buyer);
    const n = jarsCollected === undefined ? outstanding : Number(jarsCollected);
    if (!Number.isInteger(n) || n < 0) {
      throw new AppError(400, "jarsCollected must be a whole number of 0 or more");
    }
    if (n > outstanding) {
      throw new AppError(
        400,
        `Buyer only has ${outstanding} empty jar(s) to return`
      );
    }
    pickup.jarsCollected = n;
  }

  pickup.status = nextStatus;
  pickup.timeline.push({ status: nextStatus, at: new Date() });
  await pickup.save();

  const populated = await pickup.populate(POPULATE);
  res.json({ ok: true, pickup: populated });

  // Push only the side that didn't act; both sides get the socket event so any
  // open screen refetches.
  const data = { pickupId: String(pickup._id) };
  const BUYER_PUSH = {
    accepted: {
      title: "Pickup accepted",
      body: "Your seller will collect your empty jars.",
    },
    declined: {
      title: "Pickup declined",
      body: "Your seller can't collect the jars right now.",
    },
    completed: {
      title: "Jars collected",
      body: `${populated.jarsCollected} empty jar(s) returned. Thank you!`,
    },
    cancelled: {
      title: "Pickup cancelled",
      body: "Your jar pickup was cancelled.",
    },
  };

  notify
    .notifyUser(populated.buyer._id, {
      event: "pickup:update",
      payload: populated,
      push:
        isSeller && BUYER_PUSH[nextStatus]
          ? {
              ...BUYER_PUSH[nextStatus],
              data: { ...data, url: "/(buyer)/jar-returns" },
            }
          : undefined,
    })
    .catch((err) => console.error("notify pickup:update (buyer) failed:", err));

  notify
    .notifyUser(populated.seller._id, {
      event: "pickup:update",
      payload: populated,
      push:
        isBuyer && nextStatus === "cancelled"
          ? {
              title: "Pickup cancelled",
              body: `${populated.buyer?.name ?? "A buyer"} cancelled their jar pickup.`,
              data: { ...data, url: "/(seller)/jar-pickups" },
            }
          : undefined,
    })
    .catch((err) => console.error("notify pickup:update (seller) failed:", err));
}

module.exports = {
  createPickup,
  listMyPickups,
  listIncomingPickups,
  updatePickupStatus,
};
