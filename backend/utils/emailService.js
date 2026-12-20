const nodemailer = require("nodemailer");

const BREVO_EMAIL_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const BREVO_TIMEOUT_MS = 8_000;

function buildBrevoTransport(apiKey, from) {
  const namedAddress = from.match(/^(.+?)\s*<([^<>]+)>$/);
  const sender = namedAddress
    ? { name: namedAddress[1].trim(), email: namedAddress[2].trim() }
    : { name: "Paani Wala", email: from };

  return {
    async sendMail({ to, subject, html, text }) {
      const response = await fetch(BREVO_EMAIL_ENDPOINT, {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
      });

      // The response can contain recipient data. Log only the HTTP status.
      await response.body?.cancel();
      if (!response.ok) {
        throw new Error(`Brevo email API returned HTTP ${response.status}`);
      }
    },
  };
}

function buildTransport() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (apiKey) {
    const from = process.env.MAIL_FROM?.trim();
    return from ? buildBrevoTransport(apiKey, from) : null;
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport(
    {
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465, // 465 = implicit TLS, otherwise STARTTLS
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    },
    { from: process.env.MAIL_FROM || SMTP_USER }
  );
}

const transporter = buildTransport();

function isConfigured() {
  return transporter !== null;
}

if (process.env.NODE_ENV === "production" && !isConfigured()) {
  console.warn(
    "WARNING: Email delivery is unavailable. Set BREVO_API_KEY and MAIL_FROM, " +
      "or configure the SMTP transport."
  );
}

function otpEmailHtml(otp) {
  return `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#13315C">
    <h2 style="color:#1C84EE;margin:0 0 12px">Verify your Paani Wala email</h2>
    <p style="font-size:15px;line-height:22px;color:#334155">
      Enter this code in the app to activate your account:
    </p>
    <p style="text-align:center;margin:28px 0;letter-spacing:8px;font-size:32px;font-weight:800;color:#13315C">
      ${otp}
    </p>
    <p style="font-size:13px;color:#7C8794;line-height:20px">
      This code expires in 10 minutes. If you didn&apos;t create a Paani Wala account, you can ignore this email.
    </p>
  </div>`;
}

// Shared email shell for password-reset (link-based).
function actionEmailHtml({ heading, intro, buttonLabel, url, footer }) {
  return `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#13315C">
    <h2 style="color:#1C84EE;margin:0 0 12px">${heading}</h2>
    <p style="font-size:15px;line-height:22px;color:#334155">${intro}</p>
    <p style="text-align:center;margin:28px 0">
      <a href="${url}"
         style="background:#1C84EE;color:#fff;text-decoration:none;padding:14px 28px;border-radius:12px;font-weight:700;display:inline-block">
        ${buttonLabel}
      </a>
    </p>
    <p style="font-size:13px;color:#7C8794;line-height:20px">
      Or paste this link into your browser:<br/>
      <a href="${url}" style="color:#1C84EE;word-break:break-all">${url}</a>
    </p>
    <p style="font-size:12px;color:#A8B4BF;margin-top:24px">${footer}</p>
  </div>`;
}

function resetHtml(url) {
  return actionEmailHtml({
    heading: "Reset your Paani Wala password",
    intro: "We received a request to reset your password. Tap the button below to choose a new one.",
    buttonLabel: "Reset Password",
    url,
    footer: "This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email — your password won't change.",
  });
}

/** Send the verification OTP email. Never echoes the OTP back to the API. */
async function sendVerificationOtp(to, otp) {
  if (!isConfigured()) {
    console.error(
      `[emailService] Email delivery not configured — could NOT send verification email to ${to}.`
    );
    return { sent: false };
  }

  try {
    await transporter.sendMail({
      to,
      subject: "Your Paani Wala verification code",
      html: otpEmailHtml(otp),
      text: `Your Paani Wala verification code is ${otp}. It expires in 10 minutes.`,
    });
    return { sent: true };
  } catch (err) {
    console.error("[emailService] sendMail failed:", err.message);
    return { sent: false };
  }
}

/**
 * Send the password-reset email. Falls back to logging the link (and returning
 * `devLink`) when SMTP isn't configured or sending fails.
 */
async function sendPasswordResetEmail(to, url) {
  const isDev = process.env.NODE_ENV !== "production";

  if (!isConfigured()) {
    if (isDev) {
      console.log(`\n[emailService] Email delivery not configured — dev reset link for ${to}:\n${url}\n`);
    } else {
      console.error(`[emailService] Email delivery not configured — could NOT send password-reset email to ${to}.`);
    }
    return { sent: false, devLink: isDev ? url : undefined };
  }

  try {
    await transporter.sendMail({
      to,
      subject: "Reset your Paani Wala password",
      html: resetHtml(url),
      text: `Reset your Paani Wala password: ${url}`,
    });
    if (isDev) {
      console.log(`\n[emailService] Password reset email sent to ${to}. Link:\n${url}\n`);
    }
    return { sent: true, devLink: isDev ? url : undefined };
  } catch (err) {
    console.error("[emailService] sendMail failed:", err.message);
    if (isDev) {
      console.log(`\n[emailService] Fallback dev reset link for ${to}:\n${url}\n`);
    }
    return { sent: false, devLink: isDev ? url : undefined };
  }
}

module.exports = { sendVerificationOtp, sendPasswordResetEmail, isConfigured };
