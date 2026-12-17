import { apiClient } from "./client";

export interface CatalogItem {
  jarSize: number;
  title: string;
  desc: string;
  price: number;
}

export interface WatermanProduct {
  _id?: string;
  jarSize: number;
  title: string;
  desc?: string;
  price: number;
  active?: boolean;
}

export interface ProductInput {
  jarSize: number;
  title: string;
  desc?: string;
  price: number;
  active?: boolean;
}

export interface Waterman {
  _id: string;
  name: string;
  businessName: string;
  phone?: string;
  businessAddress?: string;
  isOnline: boolean;
  rating: number;
  deliveryCount: number;
  serviceRadiusKm: number;
  distanceKm?: number;
  items?: CatalogItem[];
  // Manual payment details (no gateway). Present on single getWaterman.
  upiId?: string | null;
  paymentQr?: string | null;
}

export interface PaymentDetails {
  upiId: string | null;
  paymentQr: string | null;
}

export interface WatermanStats {
  today: { deliveries: number; earnings: number };
  week: { deliveries: number; earnings: number };
  month: { deliveries: number; earnings: number };
  pending: number;
}

export async function listWatermen(
  coords?: { lat: number; lng: number },
  maxKm?: number
) {
  const params: Record<string, string> = {};
  if (coords) {
    params.lat = String(coords.lat);
    params.lng = String(coords.lng);
  }
  if (maxKm) params.maxKm = String(maxKm);
  const res = await apiClient.get<{ ok: boolean; watermen: Waterman[] }>(
    "/api/watermen",
    { params }
  );
  return res.data.watermen;
}

export async function getWaterman(id: string) {
  const res = await apiClient.get<{ ok: boolean; waterman: Waterman }>(
    `/api/watermen/${id}`
  );
  return res.data.waterman;
}

export async function setOnline(isOnline: boolean) {
  const res = await apiClient.patch<{ ok: boolean; waterman: Waterman }>(
    "/api/watermen/me/online",
    { isOnline }
  );
  return res.data.waterman;
}

export async function getMyStats() {
  const res = await apiClient.get<{ ok: boolean; stats: WatermanStats }>(
    "/api/watermen/me/stats"
  );
  return res.data.stats;
}

// Set the manual payment details customers use to pay this waterman directly.
// Pass `paymentQr: null` to remove the QR, or omit a field to leave it as-is.
export async function updateMyPayment(payload: {
  upiId?: string;
  paymentQr?: string | null;
}) {
  const res = await apiClient.patch<{
    ok: boolean;
    upiId: string | null;
    paymentQr: string | null;
  }>("/api/watermen/me/payment", payload);
  return { upiId: res.data.upiId, paymentQr: res.data.paymentQr };
}

// ── Per-waterman products (the real bottles/jars they sell) ──────────────────

export async function listMyProducts(): Promise<WatermanProduct[]> {
  const res = await apiClient.get<{ ok: boolean; products: WatermanProduct[] }>(
    "/api/watermen/me/products"
  );
  return res.data.products;
}

export async function addProduct(product: ProductInput) {
  const res = await apiClient.post<{ ok: boolean; products: WatermanProduct[] }>(
    "/api/watermen/me/products",
    product
  );
  return res.data.products;
}

export async function addProducts(products: ProductInput[]) {
  const res = await apiClient.post<{ ok: boolean; products: WatermanProduct[] }>(
    "/api/watermen/me/products",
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
    products: WatermanProduct[];
  }>(`/api/watermen/me/products/${jarSize}`, patch);
  return res.data.products;
}

export async function deleteProduct(jarSize: number) {
  const res = await apiClient.delete<{
    ok: boolean;
    products: WatermanProduct[];
  }>(`/api/watermen/me/products/${jarSize}`);
  return res.data.products;
}
