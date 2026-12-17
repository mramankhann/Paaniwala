import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../lib/auth-context";
import { setOnline as setOnlineApi } from "../../api/sellers";
import { updateMe, updateMyLocation } from "../../api/auth";
import {
  requestCurrentLocation,
  reverseGeocodePlaceName,
} from "../../lib/location";
import { toastError, toastSuccess } from "../../lib/toast";

const PRESETS = [1, 2, 3, 5, 7];

export default function ServiceAreaScreen() {
  const { user, setLocalUser } = useAuth();

  const isOnline = user?.isOnline !== false;
  const coords = user?.location?.coordinates;
  const hasCoords = !!(coords && coords.length === 2);
  const coordFallback =
    hasCoords && coords
      ? `${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}`
      : null;

  const [radius, setRadius] = useState(user?.serviceRadiusKm ?? 5);
  const [address, setAddress] = useState(user?.businessAddress ?? "");
  const [placeName, setPlaceName] = useState<string | null>(null);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  // Resolve a place name for any already-saved GPS point.
  useEffect(() => {
    if (!hasCoords || !coords) {
      setPlaceName(null);
      return;
    }
    let cancelled = false;
    void reverseGeocodePlaceName({ lat: coords[1], lng: coords[0] }).then(
      (name) => {
        if (!cancelled) setPlaceName(name);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [hasCoords, coords?.[0], coords?.[1]]);

  const locationLabel = placeName || coordFallback;

  async function toggleOnline() {
    if (!user) return;
    const next = !isOnline;
    try {
      setTogglingOnline(true);
      await setLocalUser({ ...user, isOnline: next }); // optimistic
      await setOnlineApi(next);
    } catch {
      await setLocalUser({ ...user, isOnline: !next }); // revert
      toastError({ title: "Couldn't update", message: "Please try again." });
    } finally {
      setTogglingOnline(false);
    }
  }

  async function useCurrentLocation() {
    try {
      setLocating(true);
      const res = await requestCurrentLocation();
      if (!res.ok) {
        toastError({ title: "Location", message: res.message });
        return;
      }
      const updated = await updateMyLocation(res.coords);
      await setLocalUser(updated);
      setPlaceName(res.placeName);
      toastSuccess({
        title: "Updated",
        message: "Your pickup location has been set.",
      });
    } catch (e: any) {
      toastError({
        title: "Couldn't update location",
        message: e?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setLocating(false);
    }
  }

  async function save() {
    if (!address.trim()) {
      toastError({
        title: "Address required",
        message: "Enter your business / pickup address.",
      });
      return;
    }
    try {
      setSaving(true);
      const updated = await updateMe({
        businessAddress: address.trim(),
        serviceRadiusKm: radius,
      });
      await setLocalUser(updated);
      toastSuccess({ title: "Saved", message: "Service area updated." });
    } catch (e: any) {
      toastError({
        title: "Couldn't save",
        message: e?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Service Area" />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Overview */}
        <View className="mx-5 mt-4 h-44 bg-aqua-50 rounded-3xl items-center justify-center px-6">
          <Text className="text-5xl">🗺️</Text>
          <Text
            className="text-xs text-gray-600 mt-2 text-center"
            numberOfLines={2}
          >
            {user?.businessName || user?.name || "Your business"}
          </Text>
          <Text className="text-xs font-semibold text-aqua-600 mt-1">
            {radius} km delivery radius
          </Text>
        </View>

        {/* Availability toggle (real) */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
              <Ionicons name="radio" size={18} color="#06b6d4" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-gray-900">
                Accepting Orders
              </Text>
              <Text className="text-xs text-gray-500">
                {isOnline ? "Visible to nearby customers" : "Hidden from customers"}
              </Text>
            </View>
          </View>
          {togglingOnline ? (
            <ActivityIndicator color="#06b6d4" />
          ) : (
            <TouchableOpacity
              onPress={toggleOnline}
              className={`w-12 h-7 rounded-full p-1 ${
                isOnline ? "bg-aqua-500" : "bg-gray-300"
              }`}
            >
              <View
                className={`w-5 h-5 rounded-full bg-white ${
                  isOnline ? "self-end" : "self-start"
                }`}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Pickup location (real coords) */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Pickup Location
          </Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-3">
            <View className="flex-row items-start gap-3">
              <Ionicons
                name={locationLabel ? "location" : "location-outline"}
                size={18}
                color={locationLabel ? "#06b6d4" : "#9ca3af"}
                style={{ marginTop: 2 }}
              />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-gray-900">
                  {locationLabel ? "Location set" : "Location not set"}
                </Text>
                <Text className="text-xs text-gray-500 mt-0.5">
                  {locationLabel
                    ? locationLabel
                    : "Set your GPS location so nearby buyers can find you."}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              disabled={locating}
              onPress={useCurrentLocation}
              className="bg-white border border-aqua-200 rounded-xl py-3 flex-row items-center justify-center gap-2"
            >
              {locating ? (
                <ActivityIndicator color="#06b6d4" size="small" />
              ) : (
                <Ionicons name="navigate-outline" size={16} color="#0891b2" />
              )}
              <Text className="text-sm font-semibold text-aqua-800">
                {locating ? "Getting location..." : "Use my current location"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Business address (real, editable) */}
        <View className="px-5 mt-6">
          <Input
            label="Business / Pickup Address"
            placeholder="Shop no, street, area, city — PIN"
            value={address}
            onChangeText={setAddress}
            multiline
            className="min-h-[64px]"
          />
        </View>

        {/* Radius (real) */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Delivery Radius
          </Text>
          <View className="flex-row gap-2">
            {PRESETS.map((r) => (
              <TouchableOpacity
                key={r}
                onPress={() => setRadius(r)}
                className={`flex-1 rounded-xl border-2 py-3 items-center ${
                  radius === r
                    ? "border-aqua-500 bg-aqua-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    radius === r ? "text-aqua-600" : "text-gray-700"
                  }`}
                >
                  {r} km
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text className="text-xs text-gray-400 mt-3">
            Larger radius = more orders, but longer delivery times.
          </Text>
        </View>

        <View className="px-5 mt-8 mb-10">
          <Button label="Save Settings" loading={saving} onPress={save} />
        </View>
      </ScrollView>
    </Screen>
  );
}
