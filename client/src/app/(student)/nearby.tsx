import { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { listWatermen, Waterman } from "../../api/watermen";
import { useAuth } from "../../lib/auth-context";
import { updateMyLocation } from "../../api/auth";
import { requestCurrentLocation } from "../../lib/location";

export default function NearbyScreen() {
  const router = useRouter();
  const { user, setLocalUser } = useAuth();
  const [query, setQuery] = useState("");
  const [updatingLocation, setUpdatingLocation] = useState(false);

  // Pull lat/lng from the user's saved profile location, if any.
  const coords = useMemo(() => {
    const c = user?.location?.coordinates;
    if (!c || c.length !== 2) return undefined;
    const [lng, lat] = c;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    return { lat, lng };
  }, [user?.location]);

  const fetcher = useCallback(
    () => listWatermen(coords, 25),
    [coords?.lat, coords?.lng]
  );
  const { data, loading, error, refetch } = useApi<Waterman[]>(fetcher, {
    intervalMs: 15000,
  });

  const watermen = data ?? [];
  const filtered = watermen.filter((w) =>
    (w.businessName ?? w.name ?? "")
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  async function handleUpdateLocation() {
    setUpdatingLocation(true);
    const result = await requestCurrentLocation();
    if (!result.ok) {
      setUpdatingLocation(false);
      Alert.alert("Couldn't get location", result.message);
      return;
    }
    try {
      const updated = await updateMyLocation(result.coords);
      setLocalUser(updated);
      await refetch();
    } catch (err: any) {
      Alert.alert(
        "Couldn't save location",
        err?.response?.data?.error ?? "Please try again."
      );
    } finally {
      setUpdatingLocation(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title="Nearby Watermen"
        subtitle={
          coords
            ? "Sorted by distance from you"
            : "Enable location to see watermen near you"
        }
      />

      <View className="px-5 pt-3 gap-3">
        <View className="flex-row items-center bg-gray-100 rounded-2xl px-4 py-3 gap-2">
          <Ionicons name="search" size={18} color="#9ca3af" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search watermen..."
            placeholderTextColor="#9ca3af"
            className="flex-1 text-sm text-gray-800"
          />
        </View>

        <TouchableOpacity
          onPress={handleUpdateLocation}
          disabled={updatingLocation}
          className={`flex-row items-center justify-center gap-2 rounded-2xl py-2.5 ${
            coords ? "bg-blue-50" : "bg-blue-500"
          }`}
        >
          <Ionicons
            name={coords ? "refresh-outline" : "location-outline"}
            size={16}
            color={coords ? "#3b82f6" : "#fff"}
          />
          <Text
            className={`text-sm font-semibold ${
              coords ? "text-blue-600" : "text-white"
            }`}
          >
            {updatingLocation
              ? "Updating..."
              : coords
              ? "Update my location"
              : "Use my location"}
          </Text>
        </TouchableOpacity>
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
              <ActivityIndicator color="#3b82f6" />
            </View>
          ) : error ? (
            <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
              <Text className="text-sm text-red-500">Failed to load watermen</Text>
              <TouchableOpacity onPress={refetch} className="mt-3">
                <Text className="text-blue-500 text-sm font-semibold">Retry</Text>
              </TouchableOpacity>
            </View>
          ) : filtered.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center mt-6">
              <Text className="text-3xl mb-2">💧</Text>
              <Text className="text-sm text-gray-500 font-medium">
                {query
                  ? "No watermen match your search"
                  : coords
                  ? "No watermen nearby right now"
                  : "Share your location to find watermen"}
              </Text>
              <Text className="text-xs text-gray-400 mt-1 text-center">
                {coords
                  ? "Try again in a bit or expand your search radius."
                  : "Tap 'Use my location' above to discover watermen nearby."}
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
                      pathname: "/(student)/waterman",
                      params: { id: w._id },
                    })
                  }
                  className={`bg-white border border-gray-100 rounded-2xl p-4 gap-3 ${
                    !open ? "opacity-60" : ""
                  }`}
                >
                  <View className="flex-row items-center gap-3">
                    <View className="w-14 h-14 bg-blue-100 rounded-2xl items-center justify-center">
                      <Text className="text-2xl">💧</Text>
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-base font-bold text-gray-900 flex-1">
                          {w.businessName || w.name || "Waterman"}
                        </Text>
                        {w.distanceKm !== undefined && (
                          <View className="bg-blue-50 rounded-full px-2 py-0.5">
                            <Text className="text-xs font-semibold text-blue-600">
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
                          {w.rating.toFixed(1)} · {w.deliveryCount} deliveries
                        </Text>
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
                    <Text className="text-sm font-bold text-blue-500">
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
