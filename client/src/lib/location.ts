import * as Location from "expo-location";
import { Platform } from "react-native";

export interface Coords {
  lat: number;
  lng: number;
}

export type LocationResult =
  | { ok: true; coords: Coords; placeName: string | null; accuracyMeters: number | null }
  | { ok: false; reason: "denied" | "services-off" | "error"; message: string };

/** Build a short human-readable place label from a reverse-geocode hit. */
export function formatPlaceLabel(
  place: Location.LocationGeocodedAddress | null | undefined
): string | null {
  if (!place) return null;

  // Prefer the platform's full formatted line when available (most exact).
  const formatted = place.formattedAddress?.trim();
  if (formatted) return formatted;

  const streetBit =
    [place.streetNumber, place.street].filter(Boolean).join(" ").trim() ||
    null;
  // `name` is often a landmark / building; keep it when it's not just the street.
  const name =
    place.name &&
    place.name !== place.street &&
    place.name !== streetBit
      ? place.name
      : null;

  const parts: string[] = [];
  if (name) parts.push(name);
  if (streetBit) parts.push(streetBit);
  if (place.district && place.district !== name && place.district !== streetBit) {
    parts.push(place.district);
  }
  const locality = place.city || place.subregion || null;
  if (locality && !parts.includes(locality)) parts.push(locality);
  if (place.region && !parts.includes(place.region)) parts.push(place.region);
  if (place.postalCode) parts.push(place.postalCode);

  if (parts.length === 0) {
    return place.country?.trim() || null;
  }
  return parts.join(", ");
}

/**
 * Reverse-geocode lat/lng into a place name. Never throws — returns null on
 * failure so callers can fall back to coordinates.
 */
export async function reverseGeocodePlaceName(
  coords: Coords
): Promise<string | null> {
  try {
    const hits = await Location.reverseGeocodeAsync({
      latitude: coords.lat,
      longitude: coords.lng,
    });
    // Pick the richest hit (most filled fields / longest formatted address).
    let best: Location.LocationGeocodedAddress | null = null;
    let bestScore = -1;
    for (const hit of hits) {
      const label = formatPlaceLabel(hit);
      const score =
        (label?.length ?? 0) +
        [
          hit.street,
          hit.streetNumber,
          hit.name,
          hit.district,
          hit.city,
          hit.postalCode,
        ].filter(Boolean).length *
          10;
      if (score > bestScore) {
        bestScore = score;
        best = hit;
      }
    }
    return formatPlaceLabel(best);
  } catch {
    return null;
  }
}

/** Looks up a web signup area using only a fresh device location. */
export async function lookupCurrentWebArea(
  coords: Coords,
  accuracyMeters: number | null
): Promise<string | null> {
  const query = new URLSearchParams({
    latitude: coords.lat.toFixed(3),
    longitude: coords.lng.toFixed(3),
    localityLanguage: "en",
  });

  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`,
      {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!response.ok) return null;

    const { lookupSource, locality, city, principalSubdivision } = await response.json();
    if (lookupSource !== "coordinates" && lookupSource !== "reverseGeocoding") {
      return null;
    }

    const showLocality = accuracyMeters !== null && accuracyMeters <= 200;
    const parts = [showLocality ? locality : null, city, principalSubdivision]
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter(Boolean);

    return [...new Set(parts)].join(", ") || null;
  } catch {
    return null;
  }
}

/**
 * Requests foreground location permission and returns the device coords
 * plus a best-effort place name. Always resolves — inspect the `ok` flag.
 */
export async function requestCurrentLocation(): Promise<LocationResult> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        reason: "services-off",
        message:
          "Location services are turned off. Please enable them in your device settings.",
      };
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      return {
        ok: false,
        reason: "denied",
        message:
          "Location permission denied. Paani Wala uses your location to find sellers near you.",
      };
    }

    // Expo web defaults to an indefinitely cached position without maximumAge.
    const webOptions = Platform.OS === "web" ? { maximumAge: 0, timeout: 8000 } : {};
    let pos: Location.LocationObject;
    try {
      pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true,
        ...webOptions,
      });
    } catch {
      pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        ...webOptions,
      });
    }
    const coords = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    };
    const placeName = await reverseGeocodePlaceName(coords);
    return { ok: true, coords, placeName, accuracyMeters: pos.coords.accuracy };
  } catch (err: any) {
    return {
      ok: false,
      reason: "error",
      message: err?.message ?? "Could not read your location. Try again.",
    };
  }
}

/** Returns the previously-granted permission status without prompting. */
export async function getPermissionStatus() {
  try {
    return await Location.getForegroundPermissionsAsync();
  } catch {
    return { status: "undetermined" as const };
  }
}

/**
 * Continuously watch the device position and invoke `onUpdate` on each change.
 * Used by the seller during an active delivery to stream GPS for live tracking.
 * Resolves to a subscription (call `.remove()` to stop) or null if permission
 * was denied / an error occurred. Always resolves — never throws.
 */
export async function startWatchingPosition(
  onUpdate: (coords: Coords) => void
): Promise<Location.LocationSubscription | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;
    return await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: 20, // metres moved before a new reading
        timeInterval: 5000, // ...or every 5s, whichever comes first
      },
      (pos) => onUpdate({ lat: pos.coords.latitude, lng: pos.coords.longitude })
    );
  } catch {
    return null;
  }
}
