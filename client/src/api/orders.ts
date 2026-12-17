import { apiClient } from "./client";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "declined";

export interface OrderItem {
  jarSize: number;
  title: string;
  quantity: number;
  pricePerJar: number;
}

// GeoJSON point as stored on the User (coordinates are [longitude, latitude]).
export interface GeoPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface Coords {
  lat: number;
  lng: number;
}

export interface OrderUserRef {
  _id: string;
  name?: string;
  phone?: string;
  // Profile photo (base64 data URI) so buyer and seller can see each other.
  avatar?: string | null;
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  deliveryCount?: number;
  // Registration geolocation — used to center the live-tracking map and mark
  // the delivery destination. May be absent for users who skipped location.
  location?: GeoPoint | null;
}

// Convert a stored GeoJSON point ([lng, lat]) to plain {lat,lng}, or null.
export function pointToCoords(point?: GeoPoint | null): Coords | null {
  const c = point?.coordinates;
  if (!c || c.length < 2) return null;
  const [lng, lat] = c;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export type PaymentMethod = "cod" | "upi" | "qr";

export type DeliveryType = "asap" | "scheduled";

// A concrete, bookable delivery window returned by getSeller. Capacity is
// measured in jars: `full` when remaining is 0, and `remaining` is null when
// the seller set unlimited capacity (0).
export interface DeliverySlot {
  start: string; // ISO
  end: string; // ISO
  label: string; // e.g. "Today 4:00 PM - 6:00 PM"
  full?: boolean;
  remaining?: number | null;
}

export interface ScheduledSlot {
  start: string;
  end: string;
  label: string;
}

export interface Order {
  _id: string;
  buyer: OrderUserRef;
  seller: OrderUserRef;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  address: string;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "paid" | "refunded";
  status: OrderStatus;
  deliveryType: DeliveryType;
  scheduledSlot?: ScheduledSlot;
  // Empty jars the seller collected back at delivery (count only).
  jarsReturned?: number;
  timeline: { status: OrderStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
}

// Outstanding empty jars owed to/held by a single counterparty.
export interface JarBalance {
  user: { _id: string; name?: string; businessName?: string };
  outstanding: number;
}

export interface JarBalances {
  balances: JarBalance[];
  total: number;
}

export interface CreateOrderInput {
  sellerId: string;
  items: { jarSize: number; quantity: number }[];
  address: string;
  paymentMethod?: PaymentMethod;
  deliveryType?: DeliveryType;
  slot?: { start: string; end: string };
}

export function paymentLabel(method: PaymentMethod): string {
  switch (method) {
    case "cod":
      return "Cash on Delivery";
    case "upi":
      return "UPI";
    case "qr":
      return "QR Scan";
    default:
      return method;
  }
}

export async function createOrder(input: CreateOrderInput) {
  const res = await apiClient.post<{ ok: boolean; order: Order }>(
    "/api/orders",
    input
  );
  return res.data.order;
}

// Instantly re-place a past order (ASAP) at current prices. Throws if the
// seller is offline or none of the items are still available.
export async function reorder(orderId: string) {
  const res = await apiClient.post<{ ok: boolean; order: Order }>(
    `/api/orders/${orderId}/reorder`
  );
  return res.data.order;
}

export async function listMyOrders() {
  const res = await apiClient.get<{ ok: boolean; orders: Order[] }>(
    "/api/orders/mine"
  );
  return res.data.orders;
}

export async function listIncoming() {
  const res = await apiClient.get<{ ok: boolean; orders: Order[] }>(
    "/api/orders/incoming"
  );
  return res.data.orders;
}

export async function getOrder(id: string) {
  const res = await apiClient.get<{ ok: boolean; order: Order }>(
    `/api/orders/${id}`
  );
  return res.data.order;
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
  extra?: { jarsReturned?: number }
) {
  const res = await apiClient.patch<{ ok: boolean; order: Order }>(
    `/api/orders/${id}/status`,
    { status, ...extra }
  );
  return res.data.order;
}

// Outstanding empty jars grouped by counterparty. Buyer view: what they owe
// each seller; seller view: what each buyer still holds. Zero balances omitted.
export async function getJarBalances(): Promise<JarBalances> {
  const res = await apiClient.get<{
    ok: boolean;
    balances: JarBalance[];
    total: number;
  }>("/api/orders/jar-balances");
  return { balances: res.data.balances ?? [], total: res.data.total ?? 0 };
}

// Jars in an order — one unit = one jar, so sum the item quantities.
export function jarCount(order: Pick<Order, "items">): number {
  return order.items.reduce((sum, i) => sum + i.quantity, 0);
}

export const ACTIVE_STATUSES: OrderStatus[] = [
  "pending",
  "accepted",
  "out_for_delivery",
];

export const TERMINAL_STATUSES: OrderStatus[] = [
  "delivered",
  "cancelled",
  "declined",
];

export function isActive(status: OrderStatus) {
  return ACTIVE_STATUSES.includes(status);
}

// Single source of truth for status pill colors (text + background hex).
export function statusColor(status: string): { text: string; bg: string } {
  if (status === "delivered") return { text: "#16a34a", bg: "#dcfce7" };
  if (status === "cancelled" || status === "declined")
    return { text: "#dc2626", bg: "#fee2e2" };
  if (status === "out_for_delivery")
    return { text: "#d97706", bg: "#fef3c7" };
  if (status === "accepted") return { text: "#0891b2", bg: "#cffafe" };
  return { text: "#6b7280", bg: "#f3f4f6" };
}

export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return "Waiting for seller";
    case "accepted":
      return "Accepted";
    case "out_for_delivery":
      return "On the way";
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
    case "declined":
      return "Declined";
    default:
      return status;
  }
}
