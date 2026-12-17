const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ ok: false, error: "Missing or invalid Authorization header" });
  }
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);

    // Verify the token hasn't been revoked. tokenVersion is bumped on
    // logout-all / password reset, and the account must still exist + be active.
    const user = await User.findById(decoded.sub)
      .select("tokenVersion status")
      .lean();
    if (!user) {
      return res
        .status(401)
        .json({ ok: false, error: "Invalid or expired token" });
    }
    if ((user.tokenVersion ?? 0) !== (decoded.tv ?? 0)) {
      return res
        .status(401)
        .json({ ok: false, error: "Session expired. Please log in again." });
    }
    if (user.status === "suspended") {
      return res.status(403).json({ ok: false, error: "Account suspended." });
    }

    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ ok: false, error: "Invalid or expired token" });
  }
}

module.exports = { requireAuth };
