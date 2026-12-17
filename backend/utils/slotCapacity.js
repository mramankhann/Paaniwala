const mongoose = require("mongoose");
const Order = require("../models/Order");

// Per-slot jar capacity lives here so the storefront display and the
// create-order write path can never disagree. Capacity is measured in jars
// (sum of item quantities), not orders — a buyer who books 10 jars in one
// order fills a "5 jars/slot" window the same as five 1-jar orders would.

const ACTIVE_STATUSES = { $nin: ["cancelled", "declined"] };

/**
 * How many jars are already booked into each upcoming slot for one seller.
 * Returns Map<isoStart, jars> keyed by scheduledSlot.start.toISOString().
 *
 * @param {string|ObjectId} sellerId
 * @param {Date} fromDate  only count slots at or after this instant
 * @returns {Promise<Map<string, number>>}
 */
async function bookedJarsBySlot(sellerId, fromDate) {
  const rows = await Order.aggregate([
    {
      $match: {
        seller: new mongoose.Types.ObjectId(String(sellerId)),
        deliveryType: "scheduled",
        status: ACTIVE_STATUSES,
        "scheduledSlot.start": { $gte: fromDate },
      },
    },
    {
      $group: {
        _id: "$scheduledSlot.start",
        jars: { $sum: { $sum: "$items.quantity" } },
      },
    },
  ]);

  return new Map(rows.map((r) => [new Date(r._id).toISOString(), r.jars ?? 0]));
}

/**
 * Jars already booked into one specific slot start time.
 *
 * @param {string|ObjectId} sellerId
 * @param {Date|string} slotStart
 * @returns {Promise<number>}
 */
async function bookedJarsForSlot(sellerId, slotStart) {
  const start = new Date(slotStart);
  const rows = await Order.aggregate([
    {
      $match: {
        seller: new mongoose.Types.ObjectId(String(sellerId)),
        deliveryType: "scheduled",
        status: ACTIVE_STATUSES,
        "scheduledSlot.start": start,
      },
    },
    {
      $group: {
        _id: null,
        jars: { $sum: { $sum: "$items.quantity" } },
      },
    },
  ]);
  return rows[0]?.jars ?? 0;
}

module.exports = { bookedJarsBySlot, bookedJarsForSlot };
