const mongoose = require("mongoose");
const Order = require("../models/Order");
const Message = require("../models/Message");
const AppError = require("../utils/AppError");
const notify = require("../services/notify");

// Chat is only open while the order is live. Terminal orders keep their history
// but the composer is locked (mirrors ACTIVE_STATUSES on the client).
const ACTIVE_STATUSES = ["pending", "accepted", "out_for_delivery"];

// Loads the order and asserts the caller is one of its two participants.
// Returns the caller's role + the counterparty id so handlers can target the
// other side without re-deriving it.
async function loadParticipantOrder(orderId, userId) {
  const order = await Order.findById(orderId);
  if (!order) throw new AppError(404, "Order not found");

  const isBuyer = order.buyer.toString() === userId;
  const isSeller = order.seller.toString() === userId;
  if (!isBuyer && !isSeller) throw new AppError(403, "Not your order");

  return {
    order,
    role: isBuyer ? "buyer" : "seller",
    counterpartyId: isBuyer ? order.seller : order.buyer,
  };
}

// Normalizes a (possibly populated) message into the shape both the REST
// response and the socket payload use, so the client has one type to handle.
function toDto(message, orderId, senderRole) {
  const sender = message.sender;
  const senderObj =
    sender && typeof sender === "object" && sender._id
      ? { _id: String(sender._id), name: sender.name }
      : { _id: String(sender), name: undefined };
  return {
    _id: String(message._id),
    order: String(orderId),
    orderId: String(orderId),
    sender: senderObj,
    senderRole,
    text: message.text,
    readAt: message.readAt ?? null,
    createdAt: message.createdAt,
  };
}

// Chat history is paged newest-first via a `before` cursor so long
// conversations don't load (or truncate) the whole thread at once.
const DEFAULT_PAGE = 30;
const MAX_PAGE = 50;

// GET /api/messages/:orderId  — one page of chat history (participants only).
// Query: ?before=<messageId> (older than this message) & ?limit=<n>.
// Returns messages oldest→newest (chronological) plus hasMore for infinite
// scroll. Omitting `before` returns the most recent page.
async function listMessages(req, res) {
  await loadParticipantOrder(req.params.orderId, req.user.sub);
  const orderId = req.params.orderId;

  const limit = Math.min(
    MAX_PAGE,
    Math.max(1, parseInt(req.query.limit, 10) || DEFAULT_PAGE)
  );

  const query = { order: orderId };

  // Cursor: page of messages strictly OLDER than `before` (a message id from a
  // previous page). The compound (createdAt, _id) comparison keeps paging stable
  // even if two messages happen to share a timestamp.
  const before = req.query.before;
  if (before) {
    if (!mongoose.isValidObjectId(before)) {
      throw new AppError(400, "Invalid cursor");
    }
    const anchor = await Message.findOne({ _id: before, order: orderId })
      .select("createdAt")
      .lean();
    if (!anchor) throw new AppError(400, "Invalid cursor");
    query.$or = [
      { createdAt: { $lt: anchor.createdAt } },
      {
        createdAt: anchor.createdAt,
        _id: { $lt: new mongoose.Types.ObjectId(before) },
      },
    ];
  }

  // Fetch newest-first so the cursor walks backwards through history; grab one
  // extra row to learn whether older messages remain.
  const page = await Message.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate("sender", "name");

  const hasMore = page.length > limit;
  const slice = hasMore ? page.slice(0, limit) : page;
  slice.reverse(); // chronological (oldest → newest) for the client

  res.json({
    ok: true,
    messages: slice.map((m) => toDto(m, orderId, m.senderRole)),
    hasMore,
  });
}

// POST /api/messages/:orderId  — send a message (only while the order is active)
async function sendMessage(req, res) {
  const text = (req.body.text || "").toString().trim();
  if (!text) throw new AppError(400, "Message text is required");

  const { order, role, counterpartyId } = await loadParticipantOrder(
    req.params.orderId,
    req.user.sub
  );
  if (!ACTIVE_STATUSES.includes(order.status)) {
    throw new AppError(400, "This chat is closed");
  }

  const created = await Message.create({
    order: order._id,
    sender: req.user.sub,
    senderRole: role,
    text,
  });
  const populated = await created.populate("sender", "name businessName");

  const dto = toDto(populated, order._id, role);
  res.status(201).json({ ok: true, message: dto });

  // Real-time fan-out to BOTH participants (so any open thread appends and any
  // order list refreshes its unread badge); push only the counterparty.
  const senderName =
    role === "seller"
      ? populated.sender?.businessName || populated.sender?.name || "Seller"
      : populated.sender?.name || "Buyer";
  const counterpartyUrl = role === "buyer" ? "/(seller)/chat" : "/(buyer)/chat";
  const pushBody = text.length > 120 ? `${text.slice(0, 117)}...` : text;

  notify
    .notifyUser(counterpartyId, {
      event: "chat:message",
      payload: dto,
      push: {
        title: senderName,
        body: pushBody,
        data: { orderId: String(order._id), url: counterpartyUrl },
      },
    })
    .catch((err) => console.error("notify chat:message (counterparty) failed:", err));

  notify
    .notifyUser(req.user.sub, { event: "chat:message", payload: dto })
    .catch((err) => console.error("notify chat:message (self) failed:", err));
}

// POST /api/messages/:orderId/read  — mark the counterparty's messages as read
async function markRead(req, res) {
  const { counterpartyId } = await loadParticipantOrder(
    req.params.orderId,
    req.user.sub
  );

  const result = await Message.updateMany(
    { order: req.params.orderId, sender: counterpartyId, readAt: null },
    { $set: { readAt: new Date() } }
  );

  res.json({ ok: true, updated: result.modifiedCount ?? 0 });
}

// GET /api/messages/unread  — { counts: { [orderId]: n }, total } for the caller
async function unreadCounts(req, res) {
  const me = new mongoose.Types.ObjectId(req.user.sub);

  const myOrders = await Order.find({
    $or: [{ buyer: me }, { seller: me }],
  })
    .select("_id")
    .lean();
  const ids = myOrders.map((o) => o._id);

  const counts = {};
  let total = 0;
  if (ids.length) {
    const rows = await Message.aggregate([
      { $match: { order: { $in: ids }, readAt: null, sender: { $ne: me } } },
      { $group: { _id: "$order", n: { $sum: 1 } } },
    ]);
    for (const r of rows) {
      counts[String(r._id)] = r.n;
      total += r.n;
    }
  }

  res.json({ ok: true, counts, total });
}

module.exports = { listMessages, sendMessage, markRead, unreadCounts };
