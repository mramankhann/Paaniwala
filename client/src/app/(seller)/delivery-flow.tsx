import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Linking,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { DeliveryBadge } from "../../components/ui/DeliveryBadge";
import { Avatar } from "../../components/ui/Avatar";
import { LiveTrackingMap } from "../../components/tracking/LiveTrackingMap";
import { useApi } from "../../lib/useApi";
import { useOrderEvents, emitSellerLocation } from "../../lib/socket";
import { startWatchingPosition } from "../../lib/location";
import {
  getOrder,
  getJarBalances,
  JarBalances,
  Order,
  OrderStatus,
  updateOrderStatus,
  statusLabel,
  pointToCoords,
  Coords,
} from "../../api/orders";
import { toastError, toastSuccess } from "../../lib/toast";

interface StepMeta {
  status: OrderStatus;
  title: string;
}

const FLOW_STEPS: StepMeta[] = [
  { status: "accepted", title: "Order accepted" },
  { status: "out_for_delivery", title: "On the way" },
  { status: "delivered", title: "Delivered" },
];

function nextActionFor(status: OrderStatus): {
  next: OrderStatus | null;
  label: string;
} {
  if (status === "accepted") return { next: "out_for_delivery", label: "Start Delivery" };
  if (status === "out_for_delivery") return { next: "delivered", label: "Mark Delivered" };
  return { next: null, label: "Done" };
}

export default function DeliveryFlow() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const orderId = params.id;
  const [advancing, setAdvancing] = useState(false);
  // Empties-collected prompt shown when marking a delivery complete.
  const [showJarModal, setShowJarModal] = useState(false);
  const [jarsInput, setJarsInput] = useState("0");

  const fetcher = useCallback(
    () =>
      orderId
        ? getOrder(orderId)
        : Promise.reject(new Error("Missing order id")),
    [orderId]
  );

  const { data: order, loading, error, refetch } = useApi<Order>(fetcher, {
    enabled: !!orderId,
    intervalMs: 30000,
  });
  // Live status changes arrive over the socket; polling is a 30s safety net.
  useOrderEvents(refetch);

  // Seller's own live position while delivering (also drives the map marker).
  const [myPos, setMyPos] = useState<Coords | null>(null);
  const destCoords = pointToCoords(order?.buyer?.location);

  // While the delivery is in progress, stream GPS to the buyer for live
  // tracking. Stops when leaving the screen or once it's no longer on the way.
  useEffect(() => {
    if (!orderId || order?.status !== "out_for_delivery") return;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const s = await startWatchingPosition((coords) => {
        setMyPos(coords);
        emitSellerLocation({ orderId, lat: coords.lat, lng: coords.lng });
      });
      if (cancelled) s?.remove();
      else sub = s;
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [orderId, order?.status]);

  // Empty jars this buyer still holds from previous deliveries — used to cap
  // and hint the "empties collected" prompt.
  const balancesFetcher = useCallback(() => getJarBalances(), []);
  const { data: jarData } = useApi<JarBalances>(balancesFetcher, {
    enabled: !!orderId,
  });
  const outstanding =
    jarData?.balances.find((b) => b.user._id === order?.buyer?._id)
      ?.outstanding ?? 0;

  // Perform the actual status transition (optionally recording empties).
  async function applyStatus(
    next: OrderStatus,
    extra?: { jarsReturned?: number }
  ) {
    if (!order) return;
    try {
      setAdvancing(true);
      await updateOrderStatus(order._id, next, extra);
      await refetch();
      if (next === "delivered") {
        toastSuccess({
          title: "Delivery complete 🎉",
          message: "Earnings have been credited.",
        });
        router.replace("/(seller)");
      }
    } catch (e: any) {
      toastError({
        title: "Couldn't update",
        message: e?.response?.data?.error ?? "Try again later",
      });
    } finally {
      setAdvancing(false);
    }
  }

  function advance() {
    if (!order) return;
    const { next } = nextActionFor(order.status);
    if (!next) {
      router.replace("/(seller)");
      return;
    }
    // Before completing, ask how many empties were collected — but only when the
    // buyer actually holds some. Otherwise just mark delivered.
    if (next === "delivered") {
      if (outstanding > 0) {
        setJarsInput("0");
        setShowJarModal(true);
      } else {
        applyStatus("delivered", { jarsReturned: 0 });
      }
      return;
    }
    applyStatus(next);
  }

  function stepJars(delta: number) {
    const cur = parseInt(jarsInput, 10);
    const base = Number.isFinite(cur) ? cur : 0;
    setJarsInput(String(Math.max(0, Math.min(outstanding, base + delta))));
  }

  async function confirmJars() {
    const n = parseInt(jarsInput, 10);
    const val = Number.isFinite(n) && n > 0 ? n : 0;
    if (val > outstanding) {
      toastError({
        title: "Too many",
        message: `The customer only holds ${outstanding} empty jar(s).`,
      });
      return;
    }
    setShowJarModal(false);
    await applyStatus("delivered", { jarsReturned: val });
  }

  if (loading && !order) {
    return (
      <Screen>
        <ScreenHeader title="Delivery" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#06b6d4" />
        </View>
      </Screen>
    );
  }

  if (error || !order) {
    return (
      <Screen>
        <ScreenHeader title="Delivery" />
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-sm text-red-500 text-center">
            Failed to load order
          </Text>
          <TouchableOpacity onPress={() => router.back()} className="mt-4">
            <Text className="text-aqua-600 font-semibold">Go back</Text>
          </TouchableOpacity>
        </View>
      </Screen>
    );
  }

  const currentIdx = FLOW_STEPS.findIndex((s) => s.status === order.status);
  const isTerminal =
    order.status === "delivered" ||
    order.status === "cancelled" ||
    order.status === "declined";
  const { label: ctaLabel } = nextActionFor(order.status);

  return (
    <Screen>
      <ScreenHeader
        title={`Delivery · #${order._id.slice(-5).toUpperCase()}`}
        subtitle={statusLabel(order.status)}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Live map / navigation */}
        <View className="mx-5 mt-4">
          <LiveTrackingMap seller={myPos} destination={destCoords} height={192} />
          <TouchableOpacity
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`
              )
            }
            className="mt-2 flex-row items-center justify-center gap-1.5 py-2"
          >
            <Ionicons name="navigate" size={14} color="#06b6d4" />
            <Text className="text-aqua-600 text-xs font-semibold">
              Open in Maps
            </Text>
          </TouchableOpacity>
          {order.status === "out_for_delivery" && (
            <Text className="text-[11px] text-gray-400 text-center">
              Your live location is being shared with the customer.
            </Text>
          )}
        </View>

        {/* Customer card */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center gap-3">
          {order.buyer.avatar ? (
            <Avatar
              uri={order.buyer.avatar}
              name={order.buyer.name}
              size={48}
              rounded={16}
            />
          ) : (
            <View className="w-12 h-12 bg-aqua-100 rounded-2xl items-center justify-center">
              <Ionicons name="person" size={20} color="#06b6d4" />
            </View>
          )}
          <View className="flex-1">
            <Text className="text-sm font-bold text-gray-900">
              {order.buyer.name ?? "Customer"}
            </Text>
            <Text className="text-xs text-gray-500" numberOfLines={1}>
              {order.address}
            </Text>
            {outstanding > 0 && (
              <View className="flex-row items-center gap-1 mt-1">
                <Ionicons name="water-outline" size={12} color="#d97706" />
                <Text className="text-[11px] font-semibold text-amber-600">
                  Holds {outstanding} empty jar{outstanding > 1 ? "s" : ""}
                </Text>
              </View>
            )}
          </View>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: "/(seller)/chat",
                  params: { id: order._id },
                })
              }
              className="w-10 h-10 bg-aqua-500 rounded-full items-center justify-center"
            >
              <Ionicons name="chatbubble-ellipses" size={16} color="#fff" />
            </TouchableOpacity>
            {order.buyer.phone && (
              <TouchableOpacity
                onPress={() => Linking.openURL(`tel:+91${order.buyer.phone}`)}
                className="w-10 h-10 bg-green-500 rounded-full items-center justify-center"
              >
                <Ionicons name="call" size={16} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Delivery timing */}
        <View className="mx-5 mt-3 flex-row items-center gap-2">
          <Text className="text-xs text-gray-500">Delivery</Text>
          <DeliveryBadge order={order} />
        </View>

        {/* Progress timeline */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Progress</Text>
          <View className="bg-gray-50 rounded-2xl p-4">
            {FLOW_STEPS.map((s, i) => {
              const done =
                order.status === "delivered" ||
                (currentIdx >= 0 && i <= currentIdx);
              const current = i === currentIdx && order.status !== "delivered";
              return (
                <View key={s.status} className="flex-row gap-3">
                  <View className="items-center">
                    <View
                      className={`w-7 h-7 rounded-full items-center justify-center ${
                        done ? "bg-aqua-500" : "bg-gray-200"
                      }`}
                    >
                      {done ? (
                        <Ionicons name="checkmark" size={14} color="#fff" />
                      ) : (
                        <Text className="text-xs text-gray-400">{i + 1}</Text>
                      )}
                    </View>
                    {i < FLOW_STEPS.length - 1 && (
                      <View
                        className={`w-0.5 flex-1 my-1 ${
                          done ? "bg-aqua-500" : "bg-gray-200"
                        }`}
                      />
                    )}
                  </View>
                  <View className="flex-1 pb-5">
                    <Text
                      className={`text-sm font-semibold ${
                        done ? "text-gray-900" : "text-gray-400"
                      }`}
                    >
                      {s.title}
                    </Text>
                    {current && (
                      <Text className="text-xs text-aqua-600 mt-0.5">
                        In progress
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Order summary */}
        <View className="px-5 mt-2 mb-32">
          <Text className="text-base font-bold text-gray-900 mb-3">Items</Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-2">
            {order.items.map((i) => (
              <View
                key={i.jarSize}
                className="flex-row items-center justify-between"
              >
                <Text className="text-sm text-gray-700">
                  {i.quantity}× {i.title}
                </Text>
                <Text className="text-sm font-semibold text-gray-900">
                  ₹{i.pricePerJar * i.quantity}
                </Text>
              </View>
            ))}
            <View className="h-px bg-gray-200" />
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-gray-900">You'll earn</Text>
              <Text className="text-base font-bold text-aqua-600">
                ₹{order.subtotal}
              </Text>
            </View>
            <View className="bg-orange-50 rounded-xl p-2 mt-1">
              <Text className="text-xs text-orange-700 font-medium">
                💵 Collect ₹{order.total} from customer (
                {order.paymentMethod === "upi"
                  ? "UPI"
                  : order.paymentMethod === "qr"
                  ? "QR Scan"
                  : "Cash"}
                )
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky CTA */}
      {!isTerminal && (
        <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={advancing}
            onPress={advance}
            className={`rounded-2xl py-4 items-center flex-row justify-center gap-2 ${
              advancing ? "bg-aqua-400" : "bg-aqua-500"
            }`}
          >
            <Text className="text-white text-base font-bold">
              {advancing ? "Updating..." : ctaLabel}
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {/* Empties-collected prompt (only when the buyer owes jars) */}
      <Modal
        visible={showJarModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowJarModal(false)}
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
              {order.buyer.name ?? "The customer"} is holding {outstanding} empty
              jar{outstanding > 1 ? "s" : ""}. How many did you collect now?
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
                onPress={() => setShowJarModal(false)}
                className="flex-1 border border-gray-200 rounded-2xl py-3 items-center"
              >
                <Text className="text-gray-600 font-semibold text-sm">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmJars}
                disabled={advancing}
                className={`flex-1 rounded-2xl py-3 items-center ${
                  advancing ? "bg-aqua-400" : "bg-aqua-500"
                }`}
              >
                <Text className="text-white font-semibold text-sm">
                  Confirm delivery
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
