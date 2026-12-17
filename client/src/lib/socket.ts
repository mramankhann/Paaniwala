import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { API_URL } from "../constants/config";
import type { ChatMessage } from "../api/messages";

// Single shared socket for the whole app. The JWT is passed in the connection
// handshake (auth.token) and verified server-side; on success the server joins
// this client to its private `user:<id>` room so it receives order events.
let socket: Socket | null = null;

export const connectSocket = (token: string) => {
  // Drop any previous connection (e.g. account switch) before reconnecting.
  socket?.disconnect();
  socket = io(API_URL, { auth: { token }, transports: ["websocket"] });
  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  socket?.disconnect();
  socket = null;
};

// Subscribe a screen to live order events. `onEvent` runs whenever the server
// pushes order:new / order:update for this user (typically triggers a refetch).
// The handler identity may change every render — we always call the latest via
// a ref — so the socket listeners are attached only once per mount.
export function useOrderEvents(onEvent: () => void) {
  const cb = useRef(onEvent);
  useEffect(() => {
    cb.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const handler = () => cb.current();
    s.on("order:new", handler);
    s.on("order:update", handler);
    return () => {
      s.off("order:new", handler);
      s.off("order:update", handler);
    };
  }, []);
}

// Subscribe a screen to live empty-jar pickup events: pickup:new when a buyer
// requests a collection, pickup:update on every status change. Same
// latest-callback-via-ref pattern as useOrderEvents so listeners attach once.
export function usePickupEvents(onEvent: () => void) {
  const cb = useRef(onEvent);
  useEffect(() => {
    cb.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const handler = () => cb.current();
    s.on("pickup:new", handler);
    s.on("pickup:update", handler);
    return () => {
      s.off("pickup:new", handler);
      s.off("pickup:update", handler);
    };
  }, []);
}

// Subscribe a chat thread to live messages for one order. `onMessage` runs for
// every chat:message the server pushes that belongs to `orderId`. Same
// latest-callback-via-ref pattern as useOrderEvents so listeners attach once.
export function useChatEvents(
  orderId: string | undefined,
  onMessage: (message: ChatMessage) => void
) {
  const cb = useRef(onMessage);
  useEffect(() => {
    cb.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    const s = getSocket();
    if (!s || !orderId) return;
    const handler = (message: ChatMessage) => {
      if ((message.orderId ?? message.order) === orderId) cb.current(message);
    };
    s.on("chat:message", handler);
    return () => {
      s.off("chat:message", handler);
    };
  }, [orderId]);
}

// A live seller position for one order, relayed by the backend from the
// seller's device to the buyer while a delivery is out_for_delivery.
export interface SellerLocation {
  orderId: string;
  lat: number;
  lng: number;
  at: number; // epoch ms when the server relayed it
}

// Seller side: push the current GPS position for an in-progress delivery. The
// server validates ownership + status before relaying it to the buyer.
export function emitSellerLocation(loc: {
  orderId: string;
  lat: number;
  lng: number;
}) {
  getSocket()?.emit("seller:location", loc);
}

// Buyer side: subscribe to the seller's live position for one order. Same
// latest-callback-via-ref pattern as the other hooks so listeners attach once.
export function useSellerLocation(
  orderId: string | undefined,
  onLocation: (loc: SellerLocation) => void
) {
  const cb = useRef(onLocation);
  useEffect(() => {
    cb.current = onLocation;
  }, [onLocation]);

  useEffect(() => {
    const s = getSocket();
    if (!s || !orderId) return;
    const handler = (loc: SellerLocation) => {
      if (loc.orderId === orderId) cb.current(loc);
    };
    s.on("seller:location", handler);
    return () => {
      s.off("seller:location", handler);
    };
  }, [orderId]);
}

// Fires `onAny` whenever any chat message arrives — used by list screens to
// refresh unread badges regardless of which order the message belongs to.
export function useUnreadRefresh(onAny: () => void) {
  const cb = useRef(onAny);
  useEffect(() => {
    cb.current = onAny;
  }, [onAny]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const handler = () => cb.current();
    s.on("chat:message", handler);
    return () => {
      s.off("chat:message", handler);
    };
  }, []);
}
