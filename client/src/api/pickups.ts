import { apiClient } from "./client";
import type { OrderUserRef } from "./orders";

export type PickupStatus =
  | "pending"
  | "accepted"
  | "completed"
  | "cancelled"
  | "declined";

// A standalone empty-jar collection visit. Deliveries already collect empties,
// but that only helps buyers who keep ordering — this is how someone who has
// stopped ordering gets their jars (and deposit) back.
export interface Pickup {
  _id: string;
  buyer: OrderUserRef;
  seller: OrderUserRef;
  address: string;
  // What the buyer asked to hand back vs what the seller actually took. Only
  // jarsCollected moves the jar balance, and only once status is "completed".
  jarsRequested: number;
  jarsCollected: number;
  note?: string;
  status: PickupStatus;
  timeline: { status: PickupStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface RequestPickupInput {
  sellerId: string;
  address: string;
  // Defaults server-side to everything the buyer currently holds.
  jars?: number;
  note?: string;
}

export async function requestPickup(input: RequestPickupInput) {
  const res = await apiClient.post<{ ok: boolean; pickup: Pickup }>(
    "/api/pickups",
    input
  );
  return res.data.pickup;
}

export async function listMyPickups() {
  const res = await apiClient.get<{ ok: boolean; pickups: Pickup[] }>(
    "/api/pickups/mine"
  );
  return res.data.pickups ?? [];
}

export async function listIncomingPickups() {
  const res = await apiClient.get<{ ok: boolean; pickups: Pickup[] }>(
    "/api/pickups/incoming"
  );
  return res.data.pickups ?? [];
}

export async function updatePickupStatus(
  id: string,
  status: PickupStatus,
  extra?: { jarsCollected?: number }
) {
  const res = await apiClient.patch<{ ok: boolean; pickup: Pickup }>(
    `/api/pickups/${id}/status`,
    { status, ...extra }
  );
  return res.data.pickup;
}

// Still in play: the buyer can't open a second request with the same seller
// while one of these is open, and these are what fill the seller's queue.
export function isPickupActive(p: Pickup) {
  return p.status === "pending" || p.status === "accepted";
}

export function pickupStatusLabel(status: PickupStatus) {
  switch (status) {
    case "pending":
      return "Awaiting seller";
    case "accepted":
      return "Seller will collect";
    case "completed":
      return "Collected";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
  }
}
