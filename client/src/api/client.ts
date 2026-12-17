import axios from "axios";
import { API_URL } from "../constants/config";
import { getToken } from "../lib/auth-storage";

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

apiClient.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Registered by the auth provider to force a global sign-out when the server
// rejects an authenticated request (expired or revoked token).
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only trigger sign-out for requests that actually carried a token — this
    // avoids logging out on login/register 401s (wrong credentials).
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      onUnauthorized?.();
    }
    return Promise.reject(error);
  }
);
