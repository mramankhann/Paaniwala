import Constants from "expo-constants";
import { Platform } from "react-native";

const PORT = 8085;

// Derive the dev machine's host (IP) from the Metro/Expo connection, so the
// API works on a physical device without hardcoding an IP.
// Returns null in tunnel mode (the host is an Expo proxy, not your machine).
function hostFromExpo(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost ??
    null;
  if (!hostUri) return null;

  const host = hostUri.split("/")[0].split(":")[0];
  if (!host || host === "localhost" || host === "127.0.0.1") return null;
  // Tunnel hosts (e.g. *.exp.direct) don't point at your local backend.
  if (host.includes("exp.direct") || host.includes("exp.host")) return null;

  return host;
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

function resolveApiUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL?.trim();
  const lanHost = hostFromExpo();

  // Explicit override. If it points at localhost but Expo is connected over
  // LAN (physical phone), rewrite to the Metro host — phone pe localhost
  // the phone itself hota hai, PC ka backend nahi.
  if (env) {
    try {
      const u = new URL(env);
      if (isLoopbackHost(u.hostname) && lanHost) {
        u.hostname = lanHost;
        return u.toString().replace(/\/$/, "");
      }
    } catch {
      // fall through and use env as-is
    }
    return env.replace(/\/$/, "");
  }

  // Auto-detect the LAN host from the Expo connection (dev, LAN mode).
  if (lanHost) return `http://${lanHost}:${PORT}`;

  // Sensible per-platform fallback.
  if (Platform.OS === "android") return `http://10.0.2.2:${PORT}`; // emulator
  return `http://localhost:${PORT}`; // iOS simulator / web
}

export const API_URL = resolveApiUrl().replace(/\/$/, "");
