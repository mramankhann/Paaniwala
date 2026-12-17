import { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth-context";
import { usePickupEvents } from "../../lib/socket";
import { getJarBalances, JarBalances } from "../../api/orders";
import {
  listMyPickups,
  requestPickup,
  updatePickupStatus,
  isPickupActive,
  pickupStatusLabel,
  Pickup,
} from "../../api/pickups";
import { toastError } from "../../lib/toast";
import { AQUA, GREEN } from "../../lib/theme";

// Empty jars the buyer still has to hand back, grouped per seller. Jars
// normally go back at the next delivery, but a buyer who has stopped ordering
// can request a standalone pickup from here — the seller records what they
// actually collected, which is what settles the balance.
export default function JarReturnsScreen() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();

  const balancesFetcher = useCallback(() => getJarBalances(), []);
  const { data, loading, error, refetch } = useApi<JarBalances>(
    balancesFetcher,
    { intervalMs: 30000 }
  );

  const pickupsFetcher = useCallback(() => listMyPickups(), []);
  const { data: pickups, refetch: refetchPickups } = useApi<Pickup[]>(
    pickupsFetcher,
    { intervalMs: 30000 }
  );

  const refreshAll = useCallback(() => {
    refetch();
    refetchPickups();
  }, [refetch, refetchPickups]);

  usePickupEvents(refreshAll);

  // Addresses come from the auth user, so make sure they're current before the
  // buyer fires off a request that tells the seller where to go.
  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser])
  );

  const balances = data?.balances ?? [];
  const total = data?.total ?? 0;

  // One open request per seller (the API enforces it), so each row shows
  // either a "request" CTA or the status of the request already in flight.
  const activeBySeller = useMemo(() => {
    const map = new Map<string, Pickup>();
    for (const p of pickups ?? []) {
      if (isPickupActive(p)) map.set(p.seller._id, p);
    }
    return map;
  }, [pickups]);

  const addresses = user?.addresses ?? [];
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0];

  const [busyId, setBusyId] = useState<string | null>(null);

  async function request(sellerId: string) {
    if (!defaultAddress) {
      toastError({
        title: "Address required",
        message: "Add an address so the seller knows where to collect from.",
      });
      router.push("/(buyer)/addresses");
      return;
    }
    try {
      setBusyId(sellerId);
      await requestPickup({
        sellerId,
        address: `${defaultAddress.label} — ${defaultAddress.line}`,
      });
      refreshAll();
    } catch (e: any) {
      toastError({
        title: "Couldn't request pickup",
        message: e?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function confirmCancel(pickup: Pickup) {
    Alert.alert(
      "Cancel pickup?",
      "The seller will be told you no longer need a collection.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Cancel pickup",
          style: "destructive",
          onPress: async () => {
            try {
              setBusyId(pickup.seller._id);
              await updatePickupStatus(pickup._id, "cancelled");
              refreshAll();
            } catch (e: any) {
              toastError({
                title: "Couldn't cancel",
                message: e?.response?.data?.error ?? "Please try again.",
              });
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Empty Jar Returns"
        subtitle="Jars to hand back to sellers"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        refreshControl={
          <RefreshControl refreshing={loading && !data} onRefresh={refreshAll} />
        }
      >
        {loading && !data ? (
          <View className="py-12 items-center">
            <ActivityIndicator color={AQUA} />
          </View>
        ) : error ? (
          <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
            <Text className="text-sm text-red-500">
              Failed to load jar balances
            </Text>
            <TouchableOpacity onPress={refreshAll} className="mt-3">
              <Text className="text-aqua-600 text-sm font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="pb-10">
            {/* Total card */}
            <View className="bg-aqua-50 rounded-3xl p-5 flex-row items-center justify-between mb-5">
              <View className="flex-1 pr-3">
                <Text className="text-sm text-gray-500 mb-1">
                  Total jars to return
                </Text>
                <Text className="text-4xl font-extrabold text-aqua-700">
                  {total}
                </Text>
                <Text className="text-xs text-gray-400 mt-1">
                  Hand them over at your next delivery, or request a pickup.
                </Text>
              </View>
              <View className="w-16 h-16 rounded-full bg-aqua-500 items-center justify-center">
                <Ionicons name="sync" size={30} color="#fff" />
              </View>
            </View>

            {balances.length === 0 ? (
              <View className="bg-gray-50 rounded-2xl p-8 items-center">
                <View className="w-14 h-14 rounded-full bg-emerald-100 items-center justify-center mb-3">
                  <Ionicons name="checkmark-circle" size={30} color={GREEN} />
                </View>
                <Text className="text-sm text-gray-500 font-medium">
                  All jars returned
                </Text>
                <Text className="text-xs text-gray-400 mt-1 text-center">
                  You don&apos;t owe any empty jars right now.
                </Text>
              </View>
            ) : (
              <View className="gap-3">
                <Text className="text-base font-bold text-gray-900">
                  By seller
                </Text>
                {balances.map((b) => {
                  const pickup = activeBySeller.get(b.user._id);
                  const busy = busyId === b.user._id;
                  return (
                    <View
                      key={b.user._id}
                      className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                    >
                      <View className="flex-row items-center gap-3">
                        <View className="w-11 h-11 bg-aqua-100 rounded-2xl items-center justify-center">
                          <Ionicons name="water" size={20} color={AQUA} />
                        </View>
                        <View className="flex-1">
                          <Text
                            className="text-sm font-bold text-gray-900"
                            numberOfLines={1}
                          >
                            {b.user.businessName || b.user.name || "Seller"}
                          </Text>
                          <Text className="text-xs text-gray-400">
                            {pickup
                              ? pickupStatusLabel(pickup.status)
                              : "Return at next delivery"}
                          </Text>
                        </View>
                        <View className="bg-aqua-50 rounded-full px-3 py-1.5">
                          <Text className="text-sm font-bold text-aqua-700">
                            {b.outstanding} jar{b.outstanding > 1 ? "s" : ""}
                          </Text>
                        </View>
                      </View>

                      {pickup ? (
                        <View className="flex-row items-center gap-3 pt-3 border-t border-gray-100">
                          <View className="flex-1 flex-row items-center gap-2">
                            <Ionicons
                              name={
                                pickup.status === "accepted"
                                  ? "checkmark-circle"
                                  : "time-outline"
                              }
                              size={15}
                              color={
                                pickup.status === "accepted" ? GREEN : "#d97706"
                              }
                            />
                            <Text className="text-xs text-gray-600 flex-1">
                              {pickup.status === "accepted"
                                ? `Pickup accepted for ${pickup.jarsRequested} jar${
                                    pickup.jarsRequested > 1 ? "s" : ""
                                  }`
                                : `Pickup requested for ${pickup.jarsRequested} jar${
                                    pickup.jarsRequested > 1 ? "s" : ""
                                  }`}
                            </Text>
                          </View>
                          <TouchableOpacity
                            disabled={busy}
                            onPress={() => confirmCancel(pickup)}
                            className="bg-red-50 rounded-xl px-3 py-2"
                          >
                            {busy ? (
                              <ActivityIndicator size="small" color="#dc2626" />
                            ) : (
                              <Text className="text-xs font-semibold text-red-600">
                                Cancel
                              </Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          disabled={busy}
                          onPress={() => request(b.user._id)}
                          className={`rounded-xl py-3 flex-row items-center justify-center gap-2 ${
                            busy ? "bg-aqua-300" : "bg-aqua-500"
                          }`}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <Ionicons
                              name="cube-outline"
                              size={16}
                              color="#fff"
                            />
                          )}
                          <Text className="text-sm font-semibold text-white">
                            Request pickup
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {/* How it works */}
            <View className="mt-6 bg-gray-50 rounded-2xl p-4 gap-2">
              <Text className="text-sm font-bold text-gray-800">
                How it works
              </Text>
              <Text className="text-xs text-gray-500 leading-4">
                Every jar delivered counts toward your balance. Hand your
                empties back when the seller brings your next order and
                they&apos;ll record the return. Not ordering again? Request a
                pickup and the seller will come collect them.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
