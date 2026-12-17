import { apiClient } from "./client";
import type { DeliverySlot } from "./orders";
import type { SellerAvailability } from "./auth";

export type { DeliverySlot, SellerAvailability };

/** Tracked-stock UI levels. Untracked items never show urgency. */
export type StockStatus = "untracked" | "ok" | "medium" | "low" | "out";

export interface CatalogItem {
  jarSize: number;
  title: string;
  desc: string;
  price: number;
  // Storefront stock flags (computed by the backend). `stock` is null for
  // untracked/unlimited items; a number when the seller tracks this item.
  outOfStock?: boolean;
  lowStock?: boolean;
  mediumStock?: boolean;
  stockStatus?: StockStatus;
  stock?: number | null;
}

export interface SellerProduct {
  _id?: string;
  jarSize: number;
  title: string;
  desc?: string;
  price: number;
  active?: boolean;
  // Opt-in, seller-managed stock tracking.
  trackStock?: boolean;
  stock?: number;
  lowStockThreshold?: number;
}

export interface ProductInput {
  jarSize: number;
  title: string;
  desc?: string;
  price: number;
  active?: boolean;
  trackStock?: boolean;
  stock?: number;
  lowStockThreshold?: number;
}

// Derived stock state for a seller's own product (mirrors backend stockState).
// Untracked items are always considered in stock.
export function isOut(p: Pick<SellerProduct, "trackStock" | "stock">): boolean {
  return !!p.trackStock && (p.stock ?? 0) <= 0;
}

export function isLow(
  p: Pick<SellerProduct, "trackStock" | "stock" | "lowStockThreshold">
): boolean {
  const stock = p.stock ?? 0;
  const threshold = p.lowStockThreshold ?? 0;
  return !!p.trackStock && stock > 0 && stock <= threshold;
}

/** Medium / “half” band: above low threshold, up to 2× threshold. */
export function isMedium(
  p: Pick<SellerProduct, "trackStock" | "stock" | "lowStockThreshold">
): boolean {
  if (!p.trackStock) return false;
  const stock = p.stock ?? 0;
  const threshold = p.lowStockThreshold ?? 0;
  if (stock <= 0 || stock <= threshold) return false;
  const mediumCap = Math.max(threshold * 2, threshold + 1);
  return stock <= mediumCap;
}

export function getStockStatus(
  p: Pick<SellerProduct, "trackStock" | "stock" | "lowStockThreshold">
): StockStatus {
  if (!p.trackStock) return "untracked";
  if (isOut(p)) return "out";
  if (isLow(p)) return "low";
  if (isMedium(p)) return "medium";
  return "ok";
}

export function stockStatusLabel(
  status: StockStatus,
  stock?: number | null
): string {
  const n = stock ?? 0;
  switch (status) {
    case "out":
      return "Out of stock";
    case "low":
      return `Low · ${n} left`;
    case "medium":
      return `Running low · ${n} left`;
    case "ok":
      return `${n} in stock`;
    default:
      return "Not tracked";
  }
}

export interface Seller {
  _id: string;
  name: string;
  businessName: string;
  // Seller's profile photo (base64 data URI) so buyers see who they're ordering
  // from. null when the seller hasn't set one.
  avatar?: string | null;
  phone?: string;
  businessAddress?: string;
  isOnline: boolean;
  rating: number;
  reviewCount?: number;
  deliveryCount: number;
  topRated?: boolean;
  serviceRadiusKm: number;
  distanceKm?: number;
  items?: CatalogItem[];
  // Manual payment details (no gateway). Present on single getSeller.
  upiId?: string | null;
  paymentQr?: string | null;
  // Scheduled-delivery config + concrete upcoming slots. Present on getSeller.
  availability?: SellerAvailability;
  slots?: DeliverySlot[];
  // Empty jars the signed-in buyer still owes this seller. Present on
  // getSeller; 0 when nothing is outstanding or the viewer isn't a buyer.
  pendingJars?: number;
}

export interface PaymentDetails {
  upiId: string | null;
  paymentQr: string | null;
}

export interface SellerStats {
  today: { deliveries: number; earnings: number };
  week: { deliveries: number; earnings: number };
  month: { deliveries: number; earnings: number };
  pending: number;
}

// A single month's payout/settlement summary (COD ledger).
export interface StatementSummary {
  period: string; // "YYYY-MM"
  label: string; // e.g. "July 2026"
  deliveries: number;
  earnings: number; // total cash collected (sum of order subtotals)
}

// One delivered order line within a monthly statement.
export interface StatementOrderLine {
  _id: string;
  subtotal: number;
  total: number;
  updatedAt: string;
  buyerName?: string;
}

export interface StatementDetail extends StatementSummary {
  orders: StatementOrderLine[];
}

export type SellerSort = "nearest" | "top_rated";

export async function listSellers(
  coords?: { lat: number; lng: number },
  maxKm?: number,
  sort: SellerSort = "nearest"
) {
  const params: Record<string, string> = {};
  if (coords) {
    params.lat = String(coords.lat);
    params.lng = String(coords.lng);
  }
  if (maxKm) params.maxKm = String(maxKm);
  params.sort = sort;
  const res = await apiClient.get<{ ok: boolean; sellers: Seller[] }>(
    "/api/sellers",
    { params }
  );
  return res.data.sellers;
}

export async function getSeller(id: string) {
  const res = await apiClient.get<{ ok: boolean; seller: Seller }>(
    `/api/sellers/${id}`
  );
  return res.data.seller;
}

export async function setOnline(isOnline: boolean) {
  const res = await apiClient.patch<{ ok: boolean; seller: Seller }>(
    "/api/sellers/me/online",
    { isOnline }
  );
  return res.data.seller;
}

export async function getMyStats() {
  const res = await apiClient.get<{ ok: boolean; stats: SellerStats }>(
    "/api/sellers/me/stats"
  );
  return res.data.stats;
}

// Monthly payout/settlement statements, newest first.
export async function listStatements() {
  const res = await apiClient.get<{
    ok: boolean;
    statements: StatementSummary[];
  }>("/api/sellers/me/statements");
  return res.data.statements;
}

// A single month's statement detail (period is "YYYY-MM").
export async function getStatement(period: string) {
  const res = await apiClient.get<{ ok: boolean; statement: StatementDetail }>(
    `/api/sellers/me/statements/${period}`
  );
  return res.data.statement;
}

// Set the manual payment details customers use to pay this seller directly.
// Pass `paymentQr: null` to remove the QR, or omit a field to leave it as-is.
export async function updateMyPayment(payload: {
  upiId?: string;
  paymentQr?: string | null;
}) {
  const res = await apiClient.patch<{
    ok: boolean;
    upiId: string | null;
    paymentQr: string | null;
  }>("/api/sellers/me/payment", payload);
  return { upiId: res.data.upiId, paymentQr: res.data.paymentQr };
}

// Update the seller's scheduled-delivery availability. Send only the fields
// you want to change; the backend validates and merges them.
export async function updateMyAvailability(
  payload: Partial<SellerAvailability>
) {
  const res = await apiClient.patch<{
    ok: boolean;
    availability: SellerAvailability;
  }>("/api/sellers/me/availability", payload);
  return res.data.availability;
}

// ── Per-seller products (the real bottles/jars they sell) ────────────────────

export async function listMyProducts(): Promise<SellerProduct[]> {
  const res = await apiClient.get<{ ok: boolean; products: SellerProduct[] }>(
    "/api/sellers/me/products"
  );
  return res.data.products;
}

export async function addProduct(product: ProductInput) {
  const res = await apiClient.post<{ ok: boolean; products: SellerProduct[] }>(
    "/api/sellers/me/products",
    product
  );
  return res.data.products;
}

export async function addProducts(products: ProductInput[]) {
  const res = await apiClient.post<{ ok: boolean; products: SellerProduct[] }>(
    "/api/sellers/me/products",
    { products }
  );
  return res.data.products;
}

export async function updateProduct(
  jarSize: number,
  patch: Partial<Omit<ProductInput, "jarSize">>
) {
  const res = await apiClient.patch<{
    ok: boolean;
    products: SellerProduct[];
  }>(`/api/sellers/me/products/${jarSize}`, patch);
  return res.data.products;
}

export async function deleteProduct(jarSize: number) {
  const res = await apiClient.delete<{
    ok: boolean;
    products: SellerProduct[];
  }>(`/api/sellers/me/products/${jarSize}`);
  return res.data.products;
}
