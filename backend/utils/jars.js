const mongoose = require("mongoose");
const Order = require("../models/Order");
const Pickup = require("../models/Pickup");

// Empty-jar accounting lives here so the delivery flow, the standalone pickup
// flow and the balance screens can never drift apart. A buyer's outstanding
// jars for one seller are:
//
//   jars delivered
//     − jars handed back at a later delivery   (Order.jarsReturned)
//     − jars collected on a pickup visit       (Pickup.jarsCollected)
//
// Only settled records count: delivered orders and completed pickups. A
// pending pickup request changes nothing until the seller actually collects.

const oid = (v) => new mongoose.Types.ObjectId(String(v));

// One unit of any line item is one jar, so what was handed over is just the
// sum of item quantities across delivered orders.
const GIVEN = { $sum: { $sum: "$items.quantity" } };
const RETURNED = { $sum: { $ifNull: ["$jarsReturned", 0] } };
const COLLECTED = { $sum: { $ifNull: ["$jarsCollected", 0] } };

// How many empty jars a buyer still holds from one specific seller.
// Never negative, even if the counts somehow over-settle.
async function outstandingJars(sellerId, buyerId) {
  const pair = { seller: oid(sellerId), buyer: oid(buyerId) };
  const [orderRows, pickupRows] = await Promise.all([
    Order.aggregate([
      { $match: { ...pair, status: "delivered" } },
      { $group: { _id: null, given: GIVEN, returned: RETURNED } },
    ]),
    Pickup.aggregate([
      { $match: { ...pair, status: "completed" } },
      { $group: { _id: null, collected: COLLECTED } },
    ]),
  ]);

  const given = orderRows[0]?.given ?? 0;
  const returned = orderRows[0]?.returned ?? 0;
  const collected = pickupRows[0]?.collected ?? 0;
  return Math.max(0, given - returned - collected);
}

// The same ledger, grouped by counterparty for one user. Buyers get what they
// owe each seller; sellers get what each buyer still holds. Zero balances are
// omitted. Returns [{ userId, outstanding }] — the caller hydrates the names.
async function jarBalancesByCounterparty(userId, isBuyer) {
  const me = oid(userId);
  const matchField = isBuyer ? "buyer" : "seller";
  const groupField = isBuyer ? "$seller" : "$buyer";

  const [orderRows, pickupRows] = await Promise.all([
    Order.aggregate([
      { $match: { [matchField]: me, status: "delivered" } },
      { $group: { _id: groupField, given: GIVEN, returned: RETURNED } },
    ]),
    Pickup.aggregate([
      { $match: { [matchField]: me, status: "completed" } },
      { $group: { _id: groupField, collected: COLLECTED } },
    ]),
  ]);

  // A counterparty can appear in either aggregate (or both): someone may have
  // completed a pickup for jars from orders that are also in the first list.
  const totals = new Map();
  const bucket = (id) => {
    const key = String(id);
    if (!totals.has(key)) {
      totals.set(key, { given: 0, returned: 0, collected: 0 });
    }
    return totals.get(key);
  };
  for (const r of orderRows) {
    const t = bucket(r._id);
    t.given = r.given ?? 0;
    t.returned = r.returned ?? 0;
  }
  for (const r of pickupRows) {
    bucket(r._id).collected = r.collected ?? 0;
  }

  return [...totals]
    .map(([counterpartyId, t]) => ({
      userId: counterpartyId,
      outstanding: Math.max(0, t.given - t.returned - t.collected),
    }))
    .filter((b) => b.outstanding > 0);
}

module.exports = { outstandingJars, jarBalancesByCounterparty };
