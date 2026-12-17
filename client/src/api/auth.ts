import { apiClient } from "./client";

export type UserRole = "buyer" | "seller";

export interface SavedAddress {
  _id: string;
  label: string;
  line: string;
  type: "home" | "hostel" | "office" | "other";
  isDefault: boolean;
}

export interface GeoPoint {
  type: "Point";
  coordinates: [number, number]; // [lng, lat]
}

// Seller scheduled-delivery config. `capacityPerSlot` is jars (not orders)
// and is omitted from the public seller view buyers see (they get per-slot
// `remaining` instead).
export interface SellerAvailability {
  schedulingEnabled: boolean;
  openTime: string; // "HH:MM" 24h
  closeTime: string;
  slotMinutes: number;
  capacityPerSlot?: number; // 0 = unlimited jars
  daysOff: number[]; // 0=Sun … 6=Sat
}

export interface AuthUser {
  _id: string;
  email: string;
  role: UserRole;
  name: string;
  phone?: string;
  // Profile photo as a base64 data URI, or null when unset. Shown to the other
  // party (buyer<->seller) as well as to the owner.
  avatar?: string | null;
  status: string;
  addresses?: SavedAddress[];
  location?: GeoPoint;
  // Seller fields
  businessName?: string;
  businessAddress?: string;
  isOnline?: boolean;
  serviceRadiusKm?: number;
  rating?: number;
  reviewCount?: number;
  deliveryCount?: number;
  upiId?: string | null;
  availability?: SellerAvailability;
}

export interface AuthResponse {
  ok: boolean;
  token: string;
  user: AuthUser;
}

// Register no longer logs the user in — it returns a "verify with OTP"
// response instead.
export interface RegisterResponse {
  ok: boolean;
  needsVerification: boolean;
  email: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone?: string;
  location?: { lat: number; lng: number };
  // Seller-only
  businessName?: string;
  businessAddress?: string;
}

export async function registerUser(input: RegisterInput) {
  const res = await apiClient.post<RegisterResponse>(
    "/api/auth/register",
    input
  );
  return res.data;
}

export async function loginUser(email: string, password: string) {
  const res = await apiClient.post<AuthResponse>("/api/auth/login", {
    email,
    password,
  });
  return res.data;
}

export interface ResendVerificationResponse {
  ok: boolean;
  message?: string;
}

export async function resendVerification(email: string) {
  const res = await apiClient.post<ResendVerificationResponse>(
    "/api/auth/resend-verification",
    { email }
  );
  return res.data;
}

export async function verifyOtp(email: string, otp: string) {
  const res = await apiClient.post<AuthResponse>("/api/auth/verify-otp", {
    email,
    otp,
  });
  return res.data;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  message?: string;
  devLink?: string;
}

export async function forgotPassword(email: string) {
  const res = await apiClient.post<ForgotPasswordResponse>(
    "/api/auth/forgot-password",
    { email }
  );
  return res.data;
}

export async function getMe() {
  const res = await apiClient.get<{ ok: boolean; user: AuthUser }>("/api/auth/me");
  return res.data;
}

// Kill-switch: bumps the server-side tokenVersion, invalidating every issued
// token (including the current one) across all devices.
export async function logoutAllDevices() {
  const res = await apiClient.post<{ ok: boolean; message?: string }>(
    "/api/auth/logout-all"
  );
  return res.data;
}

// Register / unregister this device's Expo push token with the backend.
export async function savePushToken(token: string) {
  const res = await apiClient.post<{ ok: boolean }>("/api/auth/push-token", {
    token,
  });
  return res.data;
}

export async function deletePushToken(token: string) {
  // axios sends a request body on DELETE via the `data` config field.
  const res = await apiClient.delete<{ ok: boolean }>("/api/auth/push-token", {
    data: { token },
  });
  return res.data;
}

export async function updateMyLocation(coords: { lat: number; lng: number }) {
  const res = await apiClient.patch<{ ok: boolean; user: AuthUser }>(
    "/api/auth/me/location",
    coords
  );
  return res.data.user;
}

export interface UpdateMeInput {
  name?: string;
  phone?: string;
  businessName?: string;
  businessAddress?: string;
  serviceRadiusKm?: number;
  // base64 data URI to set a new photo, or null/"" to clear it.
  avatar?: string | null;
}

export async function updateMe(input: UpdateMeInput) {
  const res = await apiClient.patch<{ ok: boolean; user: AuthUser }>(
    "/api/auth/me",
    input
  );
  return res.data.user;
}

// ── Address management ─────────────────────────────────────────────────────

export interface AddAddressInput {
  label: string;
  line: string;
  type?: SavedAddress["type"];
  isDefault?: boolean;
}

export async function addAddress(input: AddAddressInput) {
  const res = await apiClient.post<{ ok: boolean; user: AuthUser }>(
    "/api/auth/me/addresses",
    input
  );
  return res.data.user;
}

export async function removeAddress(id: string) {
  const res = await apiClient.delete<{ ok: boolean; user: AuthUser }>(
    `/api/auth/me/addresses/${id}`
  );
  return res.data.user;
}

export async function setDefaultAddress(id: string) {
  const res = await apiClient.patch<{ ok: boolean; user: AuthUser }>(
    `/api/auth/me/addresses/${id}/default`
  );
  return res.data.user;
}
