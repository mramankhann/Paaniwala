import { View, Text, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Constants, { ExecutionEnvironment } from "expo-constants";
import type { Coords } from "../../api/orders";
import { AQUA } from "../../lib/theme";

// expo-maps ships a native view that only exists in a development/production
// build — never in Expo Go. We detect Expo Go and render an informative live
// panel there instead, so the app keeps working without a dev build.
//
// Native Google Maps on Android requires android.config.googleMaps.apiKey in
// app.json + a rebuild. Without it, mounting GoogleMaps.View can force-quit
// the production app (seller delivery screen). Keep native maps off until that
// key is configured; the fallback panel + "Open in Maps" still cover tracking.
const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const NATIVE_MAPS_ENABLED = false; // flip true after Google Maps API key + rebuild
const nativeMapSupported =
  NATIVE_MAPS_ENABLED &&
  !isExpoGo &&
  (Platform.OS === "ios" || Platform.OS === "android");

interface Props {
  /** Live seller position streamed over the socket (null until first ping). */
  seller?: Coords | null;
  /** Delivery destination (buyer location); optional. */
  destination?: Coords | null;
  height?: number;
  /** Epoch ms of the last live update, for a "updated Xs ago" freshness hint. */
  updatedAt?: number | null;
}

// Haversine distance in metres between two coordinates.
function distanceMeters(a: Coords, b: Coords): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function fmtDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

// Rough ETA assuming ~18 km/h average for a local two-wheeler delivery.
function fmtEta(m: number): string {
  const mins = Math.max(1, Math.round((m / 1000 / 18) * 60));
  return `${mins} min`;
}

function secondsAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
}

// The real map. Kept in a child component whose body lazily requires expo-maps,
// so the native module is only touched when we actually render it (never in
// Expo Go, where requiring it would throw).
function NativeMap({
  seller,
  destination,
  center,
  height,
}: {
  seller?: Coords | null;
  destination?: Coords | null;
  center: Coords;
  height: number;
}) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GoogleMaps, AppleMaps } = require("expo-maps");

  const markers: any[] = [];
  if (seller) {
    markers.push({
      coordinates: { latitude: seller.lat, longitude: seller.lng },
      title: "Seller",
    });
  }
  if (destination) {
    markers.push({
      coordinates: { latitude: destination.lat, longitude: destination.lng },
      title: "Delivery location",
    });
  }

  const cameraPosition = {
    coordinates: { latitude: center.lat, longitude: center.lng },
    zoom: 14,
  };

  return (
    <View
      style={{ height }}
      className="rounded-3xl overflow-hidden border border-aqua-100"
    >
      {Platform.OS === "ios" ? (
        <AppleMaps.View
          style={{ flex: 1 }}
          cameraPosition={cameraPosition}
          markers={markers}
        />
      ) : (
        <GoogleMaps.View
          style={{ flex: 1 }}
          cameraPosition={cameraPosition}
          markers={markers}
        />
      )}
    </View>
  );
}

/**
 * Live delivery tracking view. Renders a real map in a dev/prod build; in Expo
 * Go (or before any coordinates arrive) it shows a live status panel with the
 * distance/ETA so the feature still works end-to-end without a native build.
 */
export function LiveTrackingMap({
  seller,
  destination,
  height = 220,
  updatedAt,
}: Props) {
  const center = seller ?? destination ?? null;
  const distance =
    seller && destination ? distanceMeters(seller, destination) : null;

  if (nativeMapSupported && center) {
    return (
      <NativeMap
        seller={seller}
        destination={destination}
        center={center}
        height={height}
      />
    );
  }

  return (
    <View
      style={{ height }}
      className="rounded-3xl overflow-hidden bg-aqua-50 border border-aqua-100 items-center justify-center px-6"
    >
      {seller ? (
        <>
          <View className="flex-row items-center gap-2">
            <View className="w-2.5 h-2.5 rounded-full bg-green-500" />
            <Text className="text-sm font-bold text-gray-900">
              Live tracking
            </Text>
          </View>
          {distance != null ? (
            <>
              <Text className="text-2xl font-extrabold text-aqua-700 mt-2">
                {fmtDistance(distance)} away
              </Text>
              <Text className="text-xs text-gray-500 mt-1">
                Approx {fmtEta(distance)} away
              </Text>
            </>
          ) : (
            <Text className="text-base font-semibold text-gray-700 mt-2">
              Seller is on the way
            </Text>
          )}
          {updatedAt != null && (
            <Text className="text-[11px] text-gray-400 mt-2">
              Updated {secondsAgo(updatedAt)}
            </Text>
          )}
        </>
      ) : (
        <>
          <Ionicons name="navigate-circle-outline" size={34} color={AQUA} />
          <Text className="text-sm font-semibold text-gray-700 mt-2">
            Waiting for live location…
          </Text>
          <Text className="text-xs text-gray-500 mt-1 text-center">
            The seller&apos;s position appears here once they start moving.
          </Text>
        </>
      )}
      {!NATIVE_MAPS_ENABLED && (
        <Text className="text-[10px] text-gray-400 mt-3 text-center">
          Use Open in Maps for turn-by-turn navigation.
        </Text>
      )}
    </View>
  );
}
