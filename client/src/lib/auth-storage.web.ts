import type { AuthUser } from "../api/auth";

// SecureStore is native-only. Keep browser sessions scoped to the current tab.
const TOKEN_KEY = "aquaflow_token";
const USER_KEY = "aquaflow_user";

export async function setToken(token: string): Promise<void> {
  window.sessionStorage.setItem(TOKEN_KEY, token);
}
export async function getToken(): Promise<string | null> {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(TOKEN_KEY);
}
export async function setUser(user: AuthUser): Promise<void> {
  window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}
export async function getUser(): Promise<AuthUser | null> {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as AuthUser; } catch { return null; }
}
export async function clearAuth(): Promise<void> {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(USER_KEY);
}
