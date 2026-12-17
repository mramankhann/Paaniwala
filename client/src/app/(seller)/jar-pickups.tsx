import { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { usePickupEvents } from "../../lib/socket";
import { getJarBalances, JarBalances } from "../../api/orders";
import {
  listIncomingPickups,
  updatePickupStatus,
  Pickup,
} from "../../api/pickups";
import { toastError } from "../../lib/toast";
import { AQUA, GREEN } from "../../lib/theme";

function fmtWhen(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return sameDay
    ? `Today, ${time}`
    : d.toLocaleDateString([], { day: "2-digit", month: "short" });
}

// Buyers asking to hand back empty jars without placing a new order. Accepting
// one is a promise to visit; completing it records how many jars actually came
// back, which is what clears the buyer's balance.
export default function JarPickupsScreen() {
  const pickupsFetcher = useCallback(() => listIncomingPickups(), []);
  const { data, loading, error, refetch } = useApi<Pickup[]>(pickupsFetcher, {
    intervalMs: 30000,
  });

  // Seller view of the jar ledger: how many empties each buyer still holds.
  // Used to cap the "collected" count so a visit can't over-settle.
  const balancesFetcher = useCallback(() => getJarBalances(), []);
  const { data: jarData, refetch: refetchBalances } = useApi<JarBalances>(
    balancesFetcher,
    { intervalMs: 30000 }
  );

  const refreshAll = useCallback(() => {
    refetch();
    refetchBalances();
  }, [refetch, refetchBalances]);

  usePickupEvents(refreshAll);
  useFocusEffect(refreshAll);

  const pickups = data ?? [];
  const outstandingByBuyer = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of jarData?.balances ?? []) map.set(b.user._id, b.outstanding);
    return map;
  }, [jarData]);

  const [actingOn, setActingOn] = useState<string | null>(null);
  const [collecting, setCollecting] = useState<Pickup | null>(null);
  const [jarsInput, setJarsInput] = useState("0");

  // Live cap for the open modal — a regular delivery may have picked up some of
  // these jars since the request was made.
  const cap = collecting
    ? outstandingByBuyer.get(collecting.buyer._id) ?? collecting.jarsRequested
    : 0;

  async function act(
    pickup: Pickup,
    status: "accepted" | "declined" | "completed",
    extra?: { jarsCollected?: number }
  ) {
    try {
      setActingOn(pickup._id);
      await updatePickupStatus(pickup._id, status, extra);
      refreshAll();
    } catch (e: any) {
      toastError({
        title: "Couldn't update",
        message: e?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setActingOn(null);
    }
  }

  function confirmDecline(pickup: Pickup) {
    Alert.alert("Decline pickup?", "The customer will be notified.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () => act(pickup, "declined"),
      },
    ]);
  }

  function openCollect(pickup: Pickup) {
    const max =
      outstandingByBuyer.get(pickup.buyer._id) ?? pickup.jarsRequested;
    setCollecting(pickup);
    setJarsInput(String(Math.min(pickup.jarsRequested, max)));
  }

  function stepJars(delta: number) {
    const cur = parseInt(jarsInput, 10);
    const base = Number.isFinite(cur) ? cur : 0;
    setJarsInput(String(Math.max(0, Math.min(cap, base + delta))));
  }

  async function confirmCollect() {
    if (!collecting) return;
    const n = parseInt(jarsInput, 10);
    const val = Number.isFinite(n) && n > 0 ? n : 0;
    if (val > cap) {
      toastError({
        title: "Too many",
        message: `This customer only holds ${cap} empty jar(s).`,
      });
      return;
    }
    const pickup = collecting;
    setCollecting(null);
    await act(pickup, "completed", { jarsCollected: val });
  }

  return (
    <Screen>
      <ScreenHeader
        title="Jar Pickups"
        subtitle="Customers returning empty jars"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={loading && !data} onRefresh={refreshAll} />
        }
      >
        <View className="bg-aqua-50 rounded-2xl p-4 flex-row gap-2 mb-4">
          <Ionicons name="information-circle-outline" size={18} color="#0891b2" />
          <Text className="text-xs text-aqua-800 flex-1 leading-5">
            These customers want to hand back empty jars without ordering
            again. Accept a request, collect the jars, then record how many you
            took.
          </Text>
        </View>

        {loading && !data ? (
          <View className="py-12 items-center">
            <ActivityIndicator color={AQUA} />
          </View>
        ) : error ? (
          <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
            <Text className="text-sm text-red-500">
              Failed to load pickup requests
            </Text>
            <TouchableOpacity onPress={refreshAll} className="mt-3">
              <Text className="text-aqua-600 text-sm font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : pickups.length === 0 ? (
          <View className="bg-gray-50 rounded-2xl p-8 items-center mt-2">
            <View className="w-14 h-14 rounded-full bg-emerald-100 items-center justify-center mb-3">
              <Ionicons name="checkmark-circle" size={30} color={GREEN} />
            </View>
            <Text className="text-sm text-gray-500 font-medium">
              No pickup requests
            </Text>
            <Text className="text-xs text-gray-400 mt-1 text-center">
              You&apos;ll see a request here when a customer wants their empty
              jars collected.
            </Text>
          </View>
        ) : (
          <View className="gap-3">
            {pickups.map((p) => {
              const isNew = p.status === "pending";
              const busy = actingOn === p._id;
              return (
                <View
                  key={p._id}
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-center gap-3">
                    {p.buyer.avatar ? (
                      <Avatar
                        uri={p.buyer.avatar}
                        name={p.buyer.name}
                        size={40}
                        rounded={12}
                      />
                    ) : (
                      <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
                        <Ionicons name="person" size={18} color={AQUA} />
                      </View>
                    )}
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-gray-900">
                        {p.buyer.name ?? "Customer"}
                      </Text>
                      <Text className="text-xs text-gray-400">
                        {fmtWhen(p.createdAt)} · {p.jarsRequested} jar
                        {p.jarsRequested > 1 ? "s" : ""}
                      </Text>
                    </View>
                    <View
                      className={`rounded-full px-3 py-1 ${
                        isNew ? "bg-amber-100" : "bg-emerald-100"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          isNew ? "text-amber-700" : "text-emerald-700"
                        }`}
                      >
                        {isNew ? "New" : "Accepted"}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-start gap-2">
                    <Ionicons
                      name="location-outline"
                      size={13}
                      color="#9ca3af"
                    />
                    <Text className="text-xs text-gray-500 flex-1">
                      {p.address}
                    </Text>
                  </View>

                  {p.note ? (
                    <View className="flex-row items-start gap-2">
                      <Ionicons
                        name="chatbubble-outline"
                        size={13}
                        color="#9ca3af"
                      />
                      <Text className="text-xs text-gray-500 flex-1">
                        {p.note}
                      </Text>
                    </View>
                  ) : null}

                  {isNew ? (
                    <View className="flex-row gap-2 pt-1 border-t border-gray-100">
                      <TouchableOpacity
                        disabled={busy}
                        onPress={() => confirmDecline(p)}
                        className="flex-1 bg-gray-50 rounded-xl py-2.5 items-center"
                      >
                        <Text className="text-xs font-semibold text-red-500">
                          Decline
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={busy}
                        onPress={() => act(p, "accepted")}
                        className={`flex-1 rounded-xl py-2.5 items-center ${
                          busy ? "bg-aqua-400" : "bg-aqua-500"
                        }`}
                      >
                        <Text className="text-xs font-semibold text-white">
                          {busy ? "…" : "Accept"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() => openCollect(p)}
                      className={`rounded-xl py-3 flex-row items-center justify-center gap-2 ${
                        busy ? "bg-aqua-400" : "bg-aqua-500"
                      }`}
                    >
                      <Ionicons name="cube-outline" size={16} color="#fff" />
                      <Text className="text-sm font-semibold text-white">
                        Record collection
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* How many empties actually came back on this visit */}
      <Modal
        visible={!!collecting}
        transparent
        animationType="fade"
        onRequestClose={() => setCollecting(null)}
      >
        <View className="flex-1 bg-black/40 items-center justify-center px-8">
          <View className="w-full bg-white rounded-3xl p-6">
            <View className="w-12 h-12 bg-amber-100 rounded-2xl items-center justify-center mb-3">
              <Ionicons name="water" size={22} color="#d97706" />
            </View>
            <Text className="text-lg font-bold text-gray-900">
              Empty jars collected
            </Text>
            <Text className="text-xs text-gray-500 mt-1">
              {collecting?.buyer.name ?? "The customer"} is holding {cap} empty
              jar{cap === 1 ? "" : "s"}. How many did you collect?
            </Text>

            <View className="flex-row items-center justify-center gap-4 mt-5">
              <TouchableOpacity
                onPress={() => stepJars(-1)}
                className="w-11 h-11 rounded-full bg-gray-100 items-center justify-center"
              >
                <Ionicons name="remove" size={20} color="#374151" />
              </TouchableOpacity>
              <TextInput
                value={jarsInput}
                onChangeText={(t) => setJarsInput(t.replace(/[^0-9]/g, ""))}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor="#9ca3af"
                className="w-20 bg-gray-100 rounded-2xl py-3 text-2xl font-bold text-gray-900 text-center"
              />
              <TouchableOpacity
                onPress={() => stepJars(1)}
                className="w-11 h-11 rounded-full bg-gray-100 items-center justify-center"
              >
                <Ionicons name="add" size={20} color="#374151" />
              </TouchableOpacity>
            </View>

            <View className="flex-row gap-3 mt-6">
              <TouchableOpacity
                onPress={() => setCollecting(null)}
                className="flex-1 border border-gray-200 rounded-2xl py-3 items-center"
              >
                <Text className="text-gray-600 font-semibold text-sm">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmCollect}
                className="flex-1 rounded-2xl py-3 items-center bg-aqua-500"
              >
                <Text className="text-white font-semibold text-sm">
                  Confirm
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
