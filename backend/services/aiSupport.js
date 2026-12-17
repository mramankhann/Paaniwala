// AI support assistant backed by NVIDIA NIM (build.nvidia.com). The endpoint is
// OpenAI-compatible, so we reuse the official `openai` SDK and just point its
// baseURL at NVIDIA. The API key lives only in the environment (never shipped
// to the client), and every reply is constrained by SYSTEM_PROMPT so the bot
// stays on-topic for Paani Wala support.
const OpenAI = require("openai");
const AppError = require("../utils/AppError");

const BASE_URL =
  process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
const MODEL = process.env.NVIDIA_MODEL || "meta/llama-3.1-8b-instruct";

// Lazily created so the server still boots when no key is configured; the
// controller surfaces a clean 503 in that case.
let client = null;
function getClient() {
  if (!process.env.NVIDIA_API_KEY) return null;
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.NVIDIA_API_KEY,
      baseURL: BASE_URL,
      // Fail fast instead of hanging (SDK default is 10 min with 2 retries):
      // keep this below the client's 60s HTTP timeout so the app receives a
      // real error rather than aborting the request itself.
      timeout: 45000,
      maxRetries: 1,
    });
  }
  return client;
}

const SYSTEM_PROMPT = `You are Paani Wala's in-app support assistant. Paani Wala is a
mobile app for ordering drinking-water jars (20L / 10L / 5L) from nearby local
sellers, delivered to the buyer's door.

Key facts you must rely on:
- Payment is CASH ON DELIVERY ONLY. There is no online/UPI/card/wallet payment.
- Delivery is usually 20-30 minutes for ASAP orders; buyers can also pick a
  seller's scheduled delivery slot.
- Buyers return empty jars to the seller at the next delivery (this is tracked
  as a count only; any deposit is settled offline between buyer and seller).
- Order statuses: Waiting for seller, Accepted, On the way, Delivered,
  Cancelled, Declined. Buyers track orders in the Orders tab and can chat with
  the seller from an active order.
- Buyers can cancel an order from the order detail screen before it is picked up.

Behaviour rules:
- Be concise, friendly and helpful. Prefer 1-4 short sentences.
- Only answer questions about using Paani Wala (orders, delivery, payment, jars,
  account, the app). Politely decline unrelated topics.
- Use the buyer's recent-order context below when they ask about "my order",
  status, or totals. Refer to an order by its short code (e.g. #AB12C).
- Never invent order details, prices, phone numbers or promises you can't back
  up. If you don't have the info, tell them to open the Orders tab.
- If you cannot resolve the issue, suggest they use "Call us" or "Email us" from
  the Support screen. Never ask for passwords or payment card details.`;

const STATUS_LABEL = {
  pending: "Waiting for seller",
  accepted: "Accepted",
  out_for_delivery: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  declined: "Declined",
};

// Compact one-line-per-order summary the model can ground answers in. Kept
// short (no PII beyond the seller's business name) to save tokens.
function formatOrdersContext(orders) {
  if (!orders || orders.length === 0) {
    return "Buyer context: this buyer has not placed any orders yet.";
  }
  const lines = orders.map((o) => {
    const code = `#${String(o._id).slice(-5).toUpperCase()}`;
    const status = STATUS_LABEL[o.status] || o.status;
    const jars = (o.items || []).reduce((sum, i) => sum + (i.quantity || 0), 0);
    const sellerName =
      o.seller?.businessName || o.seller?.name || "a local seller";
    const when = o.createdAt
      ? new Date(o.createdAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        })
      : "";
    const timing =
      o.deliveryType === "scheduled" && o.scheduledSlot?.label
        ? ` scheduled ${o.scheduledSlot.label}`
        : "";
    return `- ${code}: ${status}, ${jars} jar(s), total Rs.${o.total}, seller ${sellerName}, placed ${when}${timing}`;
  });
  return `Buyer's recent orders (most recent first):\n${lines.join("\n")}`;
}

// Runs one chat-completion turn. `history` is the sanitized array of
// { role: "user" | "assistant", content } turns; `orders` grounds the answer.
async function generateSupportReply({ history, orders }) {
  const ai = getClient();
  if (!ai) {
    throw new AppError(503, "AI support is not available right now.");
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "system", content: formatOrdersContext(orders) },
    ...history,
  ];

  const completion = await ai.chat.completions.create({
    model: MODEL,
    messages,
    max_tokens: 350,
    temperature: 0.3,
    top_p: 0.9,
  });

  const reply = completion.choices?.[0]?.message?.content?.trim();
  return (
    reply ||
    "Sorry, I couldn't come up with a response. Please try again, or use Call us / Email us on the Support screen."
  );
}

module.exports = { generateSupportReply, getClient };
