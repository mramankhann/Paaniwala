const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { sendVerificationOtp, sendPasswordResetEmail } = require("../utils/emailService");
const { toUserDto } = require("../utils/userDto");

// ── Helpers ───────────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LEN = 6;
const VERIFY_TTL_MS = 10 * 60 * 1000; // 10 minutes for OTP
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const LOGIN_MAX_ATTEMPTS = 5; // wrong passwords before a temporary lock
const LOCK_TIME_MS = 15 * 60 * 1000; // 15 minute lockout

function issueToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role, tv: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

// Generate + persist a fresh hashed OTP and email it.
async function issueVerification(user) {
  const otp = generateOtp();
  user.emailVerifyToken = hashToken(otp);
  user.emailVerifyExpires = new Date(Date.now() + VERIFY_TTL_MS);
  user.emailVerifyAttempts = 0;
  await user.save();
  await sendVerificationOtp(user.email, otp);
}

// Branded HTML form the user sees after clicking the reset link. Posts back to
// /api/auth/reset-password with hidden token + email fields. `error` renders an
// inline message when a submitted password fails validation.
function resetFormPage({ token, email, error }) {
  const errorHtml = error
    ? `<p style="color:#EF4444;font-size:14px;margin:0 0 14px">${error}</p>`
    : "";
  return `<!doctype html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Reset your password</title></head>
<body style="margin:0;font-family:Segoe UI,Arial,sans-serif;background:#F2F9FF;display:flex;min-height:100vh;align-items:center;justify-content:center">
  <form method="POST" action="/api/auth/reset-password" onsubmit="return checkMatch()"
        style="background:#fff;max-width:420px;width:90%;padding:36px 28px;border-radius:20px;box-shadow:0 10px 40px rgba(19,49,92,.12)">
    <h1 style="color:#13315C;font-size:22px;margin:0 0 6px;text-align:center">Set a new password</h1>
    <p style="color:#7C8794;font-size:14px;line-height:20px;margin:0 0 22px;text-align:center">Choose a new password for <b>${email}</b>.</p>
    ${errorHtml}
    <input type="hidden" name="token" value="${token}"/>
    <input type="hidden" name="email" value="${email}"/>
    <label style="display:block;color:#13315C;font-size:13px;font-weight:600;margin:0 0 6px">New password</label>
    <input id="pw" name="password" type="password" required minlength="${MIN_PASSWORD_LEN}"
           style="width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #D5E3F0;border-radius:12px;font-size:15px;margin:0 0 16px"/>
    <label style="display:block;color:#13315C;font-size:13px;font-weight:600;margin:0 0 6px">Confirm password</label>
    <input id="pw2" name="confirm" type="password" required minlength="${MIN_PASSWORD_LEN}"
           style="width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #D5E3F0;border-radius:12px;font-size:15px;margin:0 0 8px"/>
    <p id="mismatch" style="color:#EF4444;font-size:13px;margin:0 0 14px;display:none">Passwords don't match.</p>
    <button type="submit"
            style="width:100%;background:#1C84EE;color:#fff;border:none;padding:14px;border-radius:12px;font-weight:700;font-size:15px;cursor:pointer;margin-top:6px">
      Reset Password
    </button>
  </form>
  <script>
    function checkMatch(){
      var a=document.getElementById('pw').value,b=document.getElementById('pw2').value;
      var m=document.getElementById('mismatch');
      if(a!==b){m.style.display='block';return false;}
      m.style.display='none';return true;
    }
  </script>
</body></html>`;
}

function parseLocation(input) {
  if (!input) return undefined;
  const { lat, lng } = input;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  if (latitude < -90 || latitude > 90) return undefined;
  if (longitude < -180 || longitude > 180) return undefined;
  return { type: "Point", coordinates: [longitude, latitude] };
}

// ── Controllers ───────────────────────────────────────────────────────────────

// POST /api/auth/register
async function register(req, res) {
  const {
    name,
    email,
    password,
    role,
    phone,
    location,
    businessName,
    businessAddress,
  } = req.body;

  if (!name?.trim() || !email?.trim() || !password || !role) {
    throw new AppError(400, "name, email, password and role are required");
  }
  if (!EMAIL_RE.test(email.trim())) {
    throw new AppError(400, "Invalid email address");
  }
  if (password.length < MIN_PASSWORD_LEN) {
    throw new AppError(
      400,
      `Password must be at least ${MIN_PASSWORD_LEN} characters`
    );
  }
  if (!["buyer", "seller"].includes(role)) {
    throw new AppError(400, "role must be buyer or seller");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError(
      409,
      "An account with this email already exists. Please log in."
    );
  }

  // Sellers must register with a business address + location so that
  // buyers can be matched to them by proximity.
  if (role === "seller") {
    if (!businessAddress?.trim()) {
      throw new AppError(400, "Sellers must provide a business address.");
    }
    if (!location || parseLocation(location) === undefined) {
      throw new AppError(
        400,
        "Sellers must grant location permission so buyers can find them."
      );
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const point = parseLocation(location);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    phone: phone?.trim(),
    // New accounts stay unverified/pending until they confirm their email.
    status: "pending",
    emailVerified: false,
    ...(point ? { location: point } : {}),
    ...(role === "seller"
      ? {
          businessName: businessName?.trim() || name.trim(),
          businessAddress: businessAddress.trim(),
        }
      : {}),
  });

  // Email a verification OTP. We intentionally do NOT issue a JWT here — the
  // user must verify before they can log in.
  await issueVerification(user);

  res.status(201).json({
    ok: true,
    needsVerification: true,
    email: user.email,
  });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body;
  if (!email?.trim() || !password) {
    throw new AppError(400, "email and password are required");
  }
  if (!EMAIL_RE.test(email.trim())) {
    throw new AppError(400, "Invalid email address");
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    "+passwordHash +failedLoginAttempts +lockUntil"
  );
  if (!user) {
    throw new AppError(
      404,
      "No account found with this email. Please sign up first."
    );
  }

  // Reject early if the account is currently locked from too many failures.
  if (user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new AppError(
      429,
      `Too many failed attempts. Try again in ${mins} minute(s).`
    );
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    // Count the failure and lock the account once the threshold is hit.
    user.failedLoginAttempts = (user.failedLoginAttempts ?? 0) + 1;
    if (user.failedLoginAttempts >= LOGIN_MAX_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_TIME_MS);
      user.failedLoginAttempts = 0;
      await user.save();
      const mins = Math.ceil(LOCK_TIME_MS / 60000);
      throw new AppError(
        429,
        `Too many failed attempts. Account locked for ${mins} minutes.`
      );
    }
    await user.save();
    throw new AppError(401, "Incorrect password. Please try again.");
  }

  // Block login until the email has been verified. Not counted as a failed
  // attempt since the credentials were correct.
  if (!user.emailVerified) {
    throw new AppError(
      403,
      "Please verify your email first. Enter the OTP we sent you.",
      { needsVerification: true, email: user.email }
    );
  }

  // Successful login: clear any accumulated failure state.
  if (user.failedLoginAttempts > 0 || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
  }

  res.json({ ok: true, token: issueToken(user), user: toUserDto(user) });
}

// GET /api/auth/me
async function getMe(req, res) {
  const user = await User.findById(req.user.sub);
  if (!user) {
    throw new AppError(404, "User not found");
  }
  res.json({ ok: true, user: toUserDto(user) });
}

// PATCH /api/auth/me  — update editable profile fields
async function updateMe(req, res) {
  const { name, phone, businessName, businessAddress, serviceRadiusKm, avatar } =
    req.body ?? {};
  const update = {};

  if (name !== undefined) {
    const n = String(name).trim();
    if (!n) throw new AppError(400, "Name cannot be empty");
    update.name = n;
  }
  if (phone !== undefined) update.phone = String(phone).trim();
  // Profile photo: a base64 data URI, or null/"" to clear it (stored as "" so
  // the client's Avatar falls back to initials).
  if (avatar !== undefined) {
    if (avatar === null || avatar === "") {
      update.avatar = "";
    } else if (typeof avatar === "string" && avatar.startsWith("data:image/")) {
      update.avatar = avatar;
    } else {
      throw new AppError(400, "Invalid image");
    }
  }
  if (businessName !== undefined)
    update.businessName = String(businessName).trim();
  if (businessAddress !== undefined)
    update.businessAddress = String(businessAddress).trim();
  if (serviceRadiusKm !== undefined) {
    const r = Number(serviceRadiusKm);
    if (!Number.isFinite(r) || r < 1 || r > 50) {
      throw new AppError(400, "Service radius must be between 1 and 50 km");
    }
    update.serviceRadiusKm = Math.round(r);
  }

  const user = await User.findByIdAndUpdate(
    req.user.sub,
    { $set: update },
    { new: true, runValidators: true }
  );
  if (!user) throw new AppError(404, "User not found");
  res.json({ ok: true, user: toUserDto(user) });
}

// PATCH /api/auth/me/location  — update the user's current geolocation
async function updateMyLocation(req, res) {
  const point = parseLocation(req.body);
  if (!point) {
    throw new AppError(400, "lat and lng are required and must be valid");
  }
  const user = await User.findByIdAndUpdate(
    req.user.sub,
    { location: point },
    { new: true }
  );
  res.json({ ok: true, user: toUserDto(user) });
}

// POST /api/auth/verify-otp  { email, otp }
async function verifyOtp(req, res) {
  const { email, otp } = req.body ?? {};
  if (!email?.trim() || !EMAIL_RE.test(email.trim())) {
    throw new AppError(400, "A valid email is required");
  }
  const code = String(otp ?? "").trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, "Enter the 6-digit code from your email");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+emailVerifyToken +emailVerifyExpires +emailVerifyAttempts");

  if (!user) {
    throw new AppError(400, "Invalid or expired code. Request a new one.");
  }
  if (user.emailVerified) {
    throw new AppError(400, "Email already verified. Please log in.");
  }
  if (!user.emailVerifyToken || !user.emailVerifyExpires || user.emailVerifyExpires <= new Date()) {
    throw new AppError(400, "This code has expired. Tap Resend for a new one.");
  }

  const attempts = user.emailVerifyAttempts ?? 0;
  if (attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError(
      429,
      "Too many incorrect attempts. Tap Resend for a new code."
    );
  }

  if (user.emailVerifyToken !== hashToken(code)) {
    user.emailVerifyAttempts = attempts + 1;
    await user.save();
    const left = OTP_MAX_ATTEMPTS - user.emailVerifyAttempts;
    throw new AppError(
      400,
      left > 0
        ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`
        : "Too many incorrect attempts. Tap Resend for a new code."
    );
  }

  user.emailVerified = true;
  user.status = "active";
  user.emailVerifyToken = undefined;
  user.emailVerifyExpires = undefined;
  user.emailVerifyAttempts = 0;
  await user.save();

  res.json({
    ok: true,
    token: issueToken(user),
    user: toUserDto(user),
  });
}

// POST /api/auth/resend-verification  { email }
// Always responds ok to avoid revealing which emails have accounts.
async function resendVerification(req, res) {
  const { email } = req.body ?? {};
  if (!email?.trim() || !EMAIL_RE.test(email.trim())) {
    throw new AppError(400, "A valid email is required");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+emailVerifyToken +emailVerifyExpires +emailVerifyAttempts");

  // Only (re)send when the account exists and is still unverified.
  if (user && !user.emailVerified) {
    await issueVerification(user);
  }

  res.json({
    ok: true,
    message: "If that email needs verification, we've sent a fresh code.",
  });
}

// POST /api/auth/forgot-password  { email }
// Always responds ok (even when no account) to avoid email enumeration.
async function forgotPassword(req, res) {
  const { email } = req.body ?? {};
  if (!email?.trim() || !EMAIL_RE.test(email.trim())) {
    throw new AppError(400, "A valid email is required");
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() });

  let devLink;
  if (user) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = hashToken(rawToken);
    user.resetPasswordExpires = new Date(Date.now() + RESET_TTL_MS);
    await user.save();

    const appUrl = (
      process.env.APP_URL || `http://localhost:${process.env.PORT || 8000}`
    ).replace(/\/$/, "");
    const url = `${appUrl}/api/auth/reset-password?token=${rawToken}&email=${encodeURIComponent(
      user.email
    )}`;

    ({ devLink } = await sendPasswordResetEmail(user.email, url));
  }

  res.json({
    ok: true,
    message: "If an account exists for that email, we've sent a reset link.",
    ...(devLink ? { devLink } : {}),
  });
}

// GET /api/auth/reset-password?token=&email=  — serve the reset HTML form.
async function showResetForm(req, res) {
  try {
    const { token, email } = req.query;
    if (!token || !email) {
      return res.status(400).type("html").send(
        resultPage({
          ok: false,
          title: "Invalid link",
          message: "This reset link is missing information. Please request a new one from the app.",
        })
      );
    }

    const user = await User.findOne({
      email: String(email).trim().toLowerCase(),
      resetPasswordToken: hashToken(String(token)),
      resetPasswordExpires: { $gt: new Date() },
    }).select("+resetPasswordToken +resetPasswordExpires");

    if (!user) {
      return res.status(400).type("html").send(
        resultPage({
          ok: false,
          title: "Link expired or invalid",
          message: "This reset link is no longer valid. Open the app and request a new one.",
        })
      );
    }

    res.type("html").send(
      resetFormPage({ token: String(token), email: user.email })
    );
  } catch (err) {
    console.error("showResetForm:", err);
    res.status(500).type("html").send(
      resultPage({
        ok: false,
        title: "Something went wrong",
        message: "We couldn't load the reset form right now. Please try again in a moment.",
      })
    );
  }
}

// POST /api/auth/reset-password  { token, email, password }  — set new password.
async function resetPassword(req, res) {
  try {
    const { token, email, password } = req.body ?? {};
    if (!token || !email) {
      return res.status(400).type("html").send(
        resultPage({
          ok: false,
          title: "Invalid link",
          message: "This reset link is missing information. Please request a new one from the app.",
        })
      );
    }

    const user = await User.findOne({
      email: String(email).trim().toLowerCase(),
      resetPasswordToken: hashToken(String(token)),
      resetPasswordExpires: { $gt: new Date() },
    }).select("+resetPasswordToken +resetPasswordExpires");

    if (!user) {
      return res.status(400).type("html").send(
        resultPage({
          ok: false,
          title: "Link expired or invalid",
          message: "This reset link is no longer valid. Open the app and request a new one.",
        })
      );
    }

    // Re-render the form with an inline error if the new password is too weak.
    if (!password || String(password).length < MIN_PASSWORD_LEN) {
      return res.status(400).type("html").send(
        resetFormPage({
          token: String(token),
          email: user.email,
          error: `Password must be at least ${MIN_PASSWORD_LEN} characters.`,
        })
      );
    }

    user.passwordHash = await bcrypt.hash(String(password), 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    // Invalidate every previously issued token after a password reset.
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    res.type("html").send(
      resultPage({
        ok: true,
        title: "Password updated!",
        message: "Your password has been reset. Head back to the app and log in with your new password.",
      })
    );
  } catch (err) {
    console.error("resetPassword:", err);
    res.status(500).type("html").send(
      resultPage({
        ok: false,
        title: "Something went wrong",
        message: "We couldn't reset your password right now. Please try again in a moment.",
      })
    );
  }
}

// POST /api/auth/logout-all  — kill-switch: invalidate every issued token by
// bumping tokenVersion. The current token also stops working immediately.
async function logoutAll(req, res) {
  await User.findByIdAndUpdate(req.user.sub, { $inc: { tokenVersion: 1 } });
  res.json({ ok: true, message: "Signed out of all devices." });
}

// POST /api/auth/push-token  { token }  — register this device's Expo push
// token. $addToSet dedups so re-registering the same device is a no-op.
async function savePushToken(req, res) {
  const { token } = req.body ?? {};
  if (!token || typeof token !== "string") {
    throw new AppError(400, "A push token is required");
  }
  await User.findByIdAndUpdate(req.user.sub, {
    $addToSet: { pushTokens: token },
  });
  res.json({ ok: true });
}

// DELETE /api/auth/push-token  { token }  — drop a device's token, e.g. on
// logout so a signed-out device stops receiving pushes.
async function deletePushToken(req, res) {
  const { token } = req.body ?? {};
  if (!token || typeof token !== "string") {
    throw new AppError(400, "A push token is required");
  }
  await User.findByIdAndUpdate(req.user.sub, {
    $pull: { pushTokens: token },
  });
  res.json({ ok: true });
}

module.exports = {
  register,
  login,
  getMe,
  updateMe,
  updateMyLocation,
  verifyOtp,
  resendVerification,
  forgotPassword,
  showResetForm,
  resetPassword,
  logoutAll,
  savePushToken,
  deletePushToken,
};
