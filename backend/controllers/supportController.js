const Order = require("../models/Order");
const AppError = require("../utils/AppError");
const { generateSupportReply } = require("../services/aiSupport");

// Cap how much conversation we forward upstream — protects the token budget /
// cost and keeps latency down. Only the most recent turns matter for support.
const MAX_HISTORY = 12;
const MAX_MESSAGE_CHARS = 2000;

// POST /api/support/chat  — one AI assistant turn for the signed-in buyer.
// Body: { messages: [{ role: "user" | "assistant", content: string }, ...] }
// The last message must be from the user. Responds { ok, reply }.
async function supportChat(req, res) {
  const raw = Array.isArray(req.body.messages) ? req.body.messages : null;
  if (!raw || raw.length === 0) {
    throw new AppError(400, "A non-empty messages array is required.");
  }

  // Only keep valid user/assistant turns with non-empty text, trim overly long
  // content, and keep just the most recent MAX_HISTORY turns.
  const history = raw
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim()
    )
    .slice(-MAX_HISTORY)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, MAX_MESSAGE_CHARS),
    }));

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    throw new AppError(400, "The last message must be from the user.");
  }

  // Ground the assistant in this buyer's recent orders so it can answer
  // "where's my order" / status / total questions accurately.
  const orders = await Order.find({ buyer: req.user.sub })
    .sort("-createdAt")
    .limit(5)
    .select("status items total seller createdAt deliveryType scheduledSlot")
    .populate("seller", "name businessName")
    .lean();

  const reply = await generateSupportReply({ history, orders });
  res.json({ ok: true, reply });
}

module.exports = { supportChat };
