require("dotenv").config();

// Fail fast on missing/weak critical env so we never boot into a state where
// the first authenticated request crashes (jwt.verify/sign throws on an empty
// JWT_SECRET). Validated here at startup, alongside the other boot essentials,
// instead of surfacing as a confusing 500 on the first login.
function requireEnv() {
  const problems = [];
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    problems.push(
      "JWT_SECRET is missing or too short (need a random value of 32+ characters)"
    );
  }
  if (!process.env.MONGODB_URI) {
    problems.push("MONGODB_URI is missing (set your MongoDB connection string)");
  }
  if (problems.length) {
    console.error(
      "FATAL: invalid environment configuration:\n  - " +
        problems.join("\n  - ") +
        "\nFix backend/.env (see backend/.env.example), then restart."
    );
    process.exit(1);
  }
}
requireEnv();

const http = require("http");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const Order = require("./models/Order");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const pickupRoutes = require("./routes/pickupRoutes");
const sellerRoutes = require("./routes/sellerRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const messageRoutes = require("./routes/messageRoutes");
const supportRoutes = require("./routes/supportRoutes");
const notify = require("./services/notify");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// Behind a reverse proxy in production (e.g. Nginx / cloud LB), trust it so
// req.ip is the real client IP — otherwise every request shares the proxy IP
// and the per-IP rate limiter would throttle all users together.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(helmet());

// CORS: open in development for easy Expo testing; in production only the
// origins listed in CORS_ORIGINS (comma-separated) are allowed. Requests with
// no Origin header (React Native app, curl, server-to-server) are always
// allowed since mobile fetch doesn't send an Origin.
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const isProd = process.env.NODE_ENV === "production";

// A blank CORS_ORIGINS in production used to allow EVERY browser origin (silent
// security hole). Now we fail closed and warn loudly at boot: only same-origin
// and no-Origin (mobile app / curl / server-to-server) requests are allowed
// until a whitelist is configured.
if (isProd && allowedOrigins.length === 0) {
  console.warn(
    "WARNING: CORS_ORIGINS is empty in production — cross-origin browser " +
      "requests are blocked (only the mobile app / same-origin work). Set " +
      "CORS_ORIGINS to a comma-separated whitelist to allow specific web origins."
  );
}

// Shared origin check reused by both the REST API and the socket.io handshake.
function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true); // mobile app / curl / server-to-server
  if (!isProd) return callback(null, true); // dev: allow any origin for Expo testing
  if (allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
}

app.use(cors({ origin: corsOrigin, credentials: true }));
// Larger limit so sellers can upload a base64 QR image (no payment gateway).
app.use(express.json({ limit: "8mb" }));
// Parses the url-encoded body posted by the password-reset HTML form.
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, ts: new Date().toISOString() })
);
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/pickups", pickupRoutes);
app.use("/api/sellers", sellerRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/support", supportRoutes);

// 404 for unmatched routes + centralized error handler (must be last).
app.use(notFound);
app.use(errorHandler);

// ── Real-time (socket.io) ─────────────────────────────────────────────────────
// Wrap Express in an HTTP server so socket.io can share the same port. The same
// CORS policy the REST API uses applies to the websocket handshake.
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: corsOrigin, credentials: true },
});

// Authenticate every socket with the same JWT the REST API expects. The client
// passes the token in the connection handshake (auth.token); an invalid or
// missing token rejects the connection.
io.use((socket, next) => {
  try {
    const decoded = jwt.verify(
      socket.handshake.auth?.token,
      process.env.JWT_SECRET
    );
    socket.userId = decoded.sub;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});

// Each user joins a private room keyed by their id, so notifyUser() can target
// them across whatever device(s) they're connected from.
io.on("connection", (socket) => {
  socket.join(`user:${socket.userId}`);

  // Live delivery tracking. The seller's device streams its GPS position while
  // a delivery is in progress; we relay each ping only to the buyer of that
  // order. The emitter must be the order's assigned seller and the order must
  // be out_for_delivery, so location can't be spoofed or leaked to strangers.
  socket.on("seller:location", async (payload) => {
    try {
      const orderId = payload?.orderId;
      const lat = Number(payload?.lat);
      const lng = Number(payload?.lng);
      if (!orderId || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const order = await Order.findById(orderId)
        .select("buyer seller status")
        .lean();
      if (!order) return;
      if (String(order.seller) !== socket.userId) return;
      if (order.status !== "out_for_delivery") return;

      io.to(`user:${String(order.buyer)}`).emit("seller:location", {
        orderId: String(orderId),
        lat,
        lng,
        at: Date.now(),
      });
    } catch {
      // Ignore malformed / transient location pings — never crash the socket.
    }
  });
});

// Hand the io instance to the notify service so controllers can emit events.
notify.setIo(io);

const PORT = process.env.PORT;

connectDB()
  .then(() => {
    // Bind on all interfaces so Expo Go on a physical phone can reach the
    // API via the PC's LAN IP (localhost-only binds break phone login).
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Paani Wala API → http://0.0.0.0:${PORT} (LAN reachable)`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err);
    process.exit(1);
  });
