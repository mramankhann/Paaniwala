import { Platform } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import {
  cacheDirectory,
  copyAsync,
  deleteAsync,
  getInfoAsync,
} from "expo-file-system/legacy";
import type { StatementDetail } from "../api/sellers";

function inr(n: number) {
  const s = Math.round(n).toString();
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  if (digits.length <= 3) return (neg ? "-" : "") + digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + "," + last3;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function orderRef(id: string) {
  return `#${id.slice(-5).toUpperCase()}`;
}

function fmtDay(iso: string) {
  const d = new Date(iso);
  const day = String(d.getDate()).padStart(2, "0");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtGeneratedAt() {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}

export interface StatementPdfMeta {
  businessName?: string;
  sellerName?: string;
}

/**
 * Keep CSS table-based — Android Print WebView often hangs forever on flexbox /
 * gradients / complex layouts.
 */
export function buildStatementHtml(
  data: StatementDetail,
  meta: StatementPdfMeta = {}
): string {
  const business =
    meta.businessName?.trim() ||
    meta.sellerName?.trim() ||
    "Paani Wala Partner";
  const seller = meta.sellerName?.trim();
  const avg =
    data.deliveries > 0 ? data.earnings / data.deliveries : 0;

  const rows =
    data.orders.length === 0
      ? `<tr>
          <td colspan="5" style="text-align:center;padding:24px 8px;color:#64748b;">
            No deliveries recorded for this period.
          </td>
        </tr>`
      : data.orders
          .map(
            (o, i) => `<tr>
              <td style="text-align:center;padding:10px 6px;border-bottom:1px solid #e2e8f0;">${
                i + 1
              }</td>
              <td style="padding:10px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;">${escapeHtml(
                orderRef(o._id)
              )}</td>
              <td style="padding:10px 6px;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                o.buyerName?.trim() || "Customer"
              )}</td>
              <td style="padding:10px 6px;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                fmtDay(o.updatedAt)
              )}</td>
              <td style="text-align:right;padding:10px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#047857;">₹${escapeHtml(
                inr(o.subtotal)
              )}</td>
            </tr>`
          )
          .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    @page { margin: 24px; }
    body {
      margin: 0;
      padding: 0;
      color: #0f172a;
      font-family: Helvetica, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.4;
      background: #ffffff;
    }
    h1 { margin: 0; font-size: 22px; color: #0891b2; }
    h2 {
      margin: 22px 0 8px;
      font-size: 11px;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #0891b2;
    }
    .sub { margin: 4px 0 0; color: #334155; font-size: 13px; font-weight: 600; }
    .muted { color: #64748b; font-size: 11px; }
    .bar { height: 6px; background: #06b6d4; margin-bottom: 18px; }
    .box {
      background: #f0fdfa;
      border: 1px solid #cffafe;
      padding: 12px 14px;
      margin-top: 6px;
    }
    .note {
      margin-top: 14px;
      padding: 10px 12px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 11px;
    }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      color: #94a3b8;
      font-size: 10px;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      text-align: left;
      font-size: 10px;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      color: #64748b;
      padding: 10px 6px;
      border-bottom: 2px solid #0891b2;
      background: #f8fafc;
    }
  </style>
</head>
<body>
  <div class="bar"></div>

  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td valign="top">
        <h1>Paani Wala</h1>
        <p class="sub">Monthly Settlement Statement</p>
      </td>
      <td valign="top" align="right" class="muted">
        <strong style="display:block;color:#0f172a;font-size:13px;">${escapeHtml(
          data.label
        )}</strong>
        Period ${escapeHtml(data.period)}<br />
        Generated ${escapeHtml(fmtGeneratedAt())}
      </td>
    </tr>
  </table>

  <h2>Partner details</h2>
  <div class="box">
    <table width="100%" cellpadding="4" cellspacing="0">
      <tr>
        <td width="50%">
          <div class="muted">BUSINESS</div>
          <strong>${escapeHtml(business)}</strong>
        </td>
        <td width="50%">
          <div class="muted">STATEMENT MONTH</div>
          <strong>${escapeHtml(data.label)}</strong>
        </td>
      </tr>
      <tr>
        <td>
          <div class="muted">SELLER</div>
          <strong>${escapeHtml(seller || business)}</strong>
        </td>
        <td>
          <div class="muted">PAYMENT MODE</div>
          <strong>Cash on delivery (COD)</strong>
        </td>
      </tr>
    </table>
  </div>

  <h2>Summary</h2>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td width="33%" style="padding-right:6px;">
        <div style="border:1px solid #e2e8f0;padding:12px;">
          <div class="muted">TOTAL COLLECTED</div>
          <div style="font-size:18px;font-weight:800;color:#0891b2;">₹${escapeHtml(
            inr(data.earnings)
          )}</div>
        </div>
      </td>
      <td width="33%" style="padding:0 3px;">
        <div style="border:1px solid #e2e8f0;padding:12px;">
          <div class="muted">DELIVERIES</div>
          <div style="font-size:18px;font-weight:800;">${data.deliveries}</div>
        </div>
      </td>
      <td width="33%" style="padding-left:6px;">
        <div style="border:1px solid #e2e8f0;padding:12px;">
          <div class="muted">AVG PER DELIVERY</div>
          <div style="font-size:18px;font-weight:800;">₹${escapeHtml(
            inr(avg)
          )}</div>
        </div>
      </td>
    </tr>
  </table>

  <h2>Delivery breakdown</h2>
  <table width="100%" cellpadding="0" cellspacing="0">
    <thead>
      <tr>
        <th style="text-align:center;width:36px;">#</th>
        <th>Order</th>
        <th>Customer</th>
        <th>Date</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;">
    <tr>
      <td></td>
      <td width="240" style="border:1px solid #e2e8f0;">
        <table width="100%" cellpadding="10" cellspacing="0">
          <tr>
            <td class="muted">Deliveries</td>
            <td align="right"><strong>${data.deliveries}</strong></td>
          </tr>
          <tr style="background:#ecfeff;">
            <td class="muted">Total collected</td>
            <td align="right"><strong style="color:#0891b2;font-size:15px;">₹${escapeHtml(
              inr(data.earnings)
            )}</strong></td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <div class="note">
    This statement lists cash collected from delivered orders for the selected month.
    Amounts are based on order subtotals recorded in Paani Wala.
  </div>

  <div class="footer">
    Paani Wala · Settlement statement · For partner records only
  </div>
</body>
</html>`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${ms}ms`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function renamePdf(uri: string, filename: string) {
  if (!cacheDirectory) return uri;
  const dest = `${cacheDirectory}${filename}`;
  try {
    const info = await getInfoAsync(dest);
    if (info.exists) {
      await deleteAsync(dest, { idempotent: true });
    }
    await copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

/** Build the PDF file and return a shareable local URI. */
export async function createStatementPdf(
  data: StatementDetail,
  meta: StatementPdfMeta = {}
): Promise<string> {
  const html = buildStatementHtml(data, meta);

  // Android Print WebView can hang; fail fast so the UI is not stuck forever.
  const { uri } = await withTimeout(
    Print.printToFileAsync({
      html,
      base64: false,
      ...(Platform.OS === "android" ? { width: 612, height: 792 } : {}),
    }),
    20000,
    "PDF generation"
  );

  const safePeriod = data.period.replace(/[^\d-]/g, "") || "statement";
  const filename = `PaaniWala-Statement-${safePeriod}.pdf`;
  return renamePdf(uri, filename);
}

export async function shareStatementPdf(
  data: StatementDetail,
  meta: StatementPdfMeta = {}
) {
  const shareUri = await createStatementPdf(data, meta);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is not available on this device");
  }

  await Sharing.shareAsync(shareUri, {
    mimeType: "application/pdf",
    dialogTitle: `Paani Wala ${data.label} statement`,
    UTI: "com.adobe.pdf",
  });
}
