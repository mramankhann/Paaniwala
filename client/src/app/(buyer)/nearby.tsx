import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { listSellers, Seller, SellerSort } from "../../api/sellers";
import { useAuth } from "../../lib/auth-context";
import { updateMyLocation } from "../../api/auth";
import {
  requestCurrentLocation,
  reverseGeocodePlaceName,
} from "../../lib/location";
import { AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

export default function NearbyScreen() {
  const router = useRouter();
  const { user, setLocalUser } = useAuth();
  const [query, setQuery] = useState("");
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [sortBy, setSortBy] = useState<SellerSort>("nearest");
  const [placeName, setPlaceName] = useState<string | null>(null);

  // Pull lat/lng from the user's saved profile location, if any.
  const coords = useMemo(() => {
    const c = user?.location?.coordinates;
    if (!c || c.length !== 2) return undefined;
    const [lng, lat] = c;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    return { lat, lng };
  }, [user?.location]);

  useEffect(() => {
    if (!coords) {
      setPlaceName(null);
      return;
    }
    let cancelled = false;
    void reverseGeocodePlaceName(coords).then((name) => {
      if (!cancelled) setPlaceName(name);
    });
    return () => {
      cancelled = true;
    };
  }, [coords?.lat, coords?.lng]);

  const fetcher = useCallback(
    () => listSellers(coords, 25, sortBy),
    [coords?.lat, coords?.lng, sortBy]
  );
  const { data, loading, error, refetch } = useApi<Seller[]>(fetcher, {
    intervalMs: 15000,
  });

  const sellers = data ?? [];
  const filtered = sellers.filter((w) =>
    (w.businessName ?? w.name ?? "")
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  async function handleUpdateLocation() {
    setUpdatingLocation(true);
    const result = await requestCurrentLocation();
    if (!result.ok) {
      setUpdatingLocation(false);
      toastError({ title: "Couldn't get location", message: result.message });
      return;
    }
    try {
      const updated = await updateMyLocation(result.coords);
      setLocalUser(updated);
      setPlaceName(result.placeName);
      await refetch();
    } catch (err: any) {
      toastError({
        title: "Couldn't save location",
        message: err?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setUpdatingLocation(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title="Nearby Sellers"
        subtitle={
          sortBy === "top_rated"
            ? "Highest-rated sellers first"
            : placeName
            ? `Near ${placeName}`
            : coords
            ? "Sorted by distance from you"
            : "Enable location to see sellers near you"
        }
      />

      <View className="px-5 pt-3 gap-3">
        <View className="flex-row items-center bg-gray-100 rounded-2xl px-4 py-3 gap-2">
          <Ionicons name="search" size={18} color="#9ca3af" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search sellers..."
            placeholderTextColor="#9ca3af"
            className="flex-1 text-sm text-gray-800"
          />
        </View>

        <TouchableOpacity
          onPress={handleUpdateLocation}
          disabled={updatingLocation}
          className={`flex-row items-center justify-center gap-2 rounded-2xl py-2.5 ${
            coords ? "bg-aqua-50" : "bg-aqua-500"
          }`}
        >
          <Ionicons
            name={coords ? "refresh-outline" : "location-outline"}
            size={16}
            color={coords ? AQUA : "#fff"}
          />
          <Text
            className={`text-sm font-semibold ${
              coords ? "text-aqua-600" : "text-white"
            }`}
          >
            {updatingLocation
              ? "Updating..."
              : coords
              ? "Update my location"
              : "Use my location"}
          </Text>
        </TouchableOpacity>

        <View className="flex-row bg-gray-100 rounded-2xl p-1">
          {(["nearest", "top_rated"] as SellerSort[]).map((s) => (
            <TouchableOpacity
              key={s}
              onPress={() => setSortBy(s)}
              className={`flex-1 py-2 rounded-xl items-center ${
                sortBy === s ? "bg-white" : ""
              }`}
            >
              <Text
                className={`text-sm font-semibold ${
                  sortBy === s ? "text-aqua-600" : "text-gray-500"
                }`}
              >
                {s === "nearest" ? "Nearest" : "Top rated"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        refreshControl={
          <RefreshControl refreshing={loading && !data} onRefresh={refetch} />
        }
      >
        <View className="gap-3 pb-8">
          {loading && !data ? (
            <View className="py-12 items-center">
              <ActivityIndicator color={AQUA} />
            </View>
          ) : error ? (
            <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
              <Text className="text-sm text-red-500">Failed to load sellers</Text>
              <TouchableOpacity onPress={refetch} className="mt-3">
                <Text className="text-aqua-600 text-sm font-semibold">Retry</Text>
              </TouchableOpacity>
            </View>
          ) : filtered.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center mt-6">
              <View className="w-14 h-14 rounded-full bg-aqua-100 items-center justify-center mb-3">
                <Ionicons name="water-outline" size={26} color={AQUA} />
              </View>
              <Text className="text-sm text-gray-500 font-medium">
                {query
                  ? "No sellers match your search"
                  : coords
                  ? "No sellers nearby right now"
                  : "Share your location to find sellers"}
              </Text>
              <Text className="text-xs text-gray-400 mt-1 text-center">
                {coords
                  ? "No sellers deliver to your area yet. Try updating your location."
                  : "Tap 'Use my location' above to discover sellers nearby."}
              </Text>
            </View>
          ) : (
            filtered.map((w) => {
              const open = w.isOnline;
              return (
                <TouchableOpacity
                  key={w._id}
                  activeOpacity={0.85}
                  disabled={!open}
                  onPress={() =>
                    router.push({
                      pathname: "/(buyer)/seller",
                      params: { id: w._id },
                    })
                  }
                  className={`bg-white border border-gray-100 rounded-2xl p-4 gap-3 ${
                    !open ? "opacity-60" : ""
                  }`}
                >
                  <View className="flex-row items-center gap-3">
                    {w.avatar ? (
                      <Avatar
                        uri={w.avatar}
                        name={w.businessName || w.name}
                        size={56}
                        rounded={16}
                      />
                    ) : (
                      <View className="w-14 h-14 bg-aqua-100 rounded-2xl items-center justify-center">
                        <Ionicons name="water" size={26} color={AQUA} />
                      </View>
                    )}
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-base font-bold text-gray-900 flex-1">
                          {w.businessName || w.name || "Seller"}
                        </Text>
                        {w.distanceKm !== undefined && (
                          <View className="bg-aqua-50 rounded-full px-2 py-0.5">
                            <Text className="text-xs font-semibold text-aqua-600">
                              {w.distanceKm < 1
                                ? `${Math.round(w.distanceKm * 1000)} m`
                                : `${w.distanceKm} km`}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View className="flex-row items-center gap-2 mt-1">
                        <Ionicons name="star" size={12} color="#f59e0b" />
                        <Text className="text-xs text-gray-600">
                          {w.rating.toFixed(1)} ({w.reviewCount ?? 0}) ·{" "}
                          {w.deliveryCount} deliveries
                        </Text>
                        {w.topRated && (
                          <View className="bg-amber-100 rounded-full px-2 py-0.5 flex-row items-center gap-1">
                            <Ionicons name="ribbon" size={10} color="#b45309" />
                            <Text className="text-[10px] font-semibold text-amber-700">
                              Top rated
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  <View className="flex-row items-center justify-between pt-2 border-t border-gray-100">
                    <View className="flex-row gap-4">
                      <View className="flex-row items-center gap-1">
                        <Ionicons name="location-outline" size={14} color="#6b7280" />
                        <Text className="text-xs text-gray-600">
                          {w.serviceRadiusKm} km radius
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <View
                          className={`w-2 h-2 rounded-full ${
                            open ? "bg-green-500" : "bg-gray-400"
                          }`}
                        />
                        <Text className="text-xs text-gray-600">
                          {open ? "Online" : "Offline"}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-sm font-bold text-aqua-600">
                      {open ? "Order →" : "Closed"}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
