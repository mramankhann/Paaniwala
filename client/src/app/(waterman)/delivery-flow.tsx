import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import {
  getOrder,
  Order,
  OrderStatus,
  updateOrderStatus,
  statusLabel,
} from "../../api/orders";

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

  const fetcher = useCallback(
    () =>
      orderId
        ? getOrder(orderId)
        : Promise.reject(new Error("Missing order id")),
    [orderId]
  );

  const { data: order, loading, error, refetch } = useApi<Order>(fetcher, {
    enabled: !!orderId,
    intervalMs: 5000,
  });

  async function advance() {
    if (!order) return;
    const { next } = nextActionFor(order.status);
    if (!next) {
      router.replace("/(waterman)");
      return;
    }
    try {
      setAdvancing(true);
      await updateOrderStatus(order._id, next);
      await refetch();
      if (next === "delivered") {
        Alert.alert("Delivery complete 🎉", "Earnings have been credited.", [
          { text: "OK", onPress: () => router.replace("/(waterman)") },
        ]);
      }
    } catch (e: any) {
      Alert.alert(
        "Couldn't update",
        e?.response?.data?.error ?? "Try again later"
      );
    } finally {
      setAdvancing(false);
    }
  }

  if (loading && !order) {
    return (
      <Screen>
        <ScreenHeader title="Delivery" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#10b981" />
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
            <Text className="text-emerald-600 font-semibold">Go back</Text>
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
        {/* Map placeholder */}
        <View className="mx-5 mt-4 h-48 bg-emerald-50 rounded-3xl items-center justify-center">
          <Text className="text-5xl">🗺️</Text>
          <Text className="text-xs text-gray-500 mt-2">
            Tap "Open in Maps" to navigate
          </Text>
          <TouchableOpacity
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`
              )
            }
            className="bg-emerald-500 rounded-xl px-4 py-1.5 mt-3"
          >
            <Text className="text-white text-xs font-semibold">Open in Maps</Text>
          </TouchableOpacity>
        </View>

        {/* Customer card */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center gap-3">
          <View className="w-12 h-12 bg-emerald-100 rounded-2xl items-center justify-center">
            <Ionicons name="person" size={20} color="#10b981" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-gray-900">
              {order.student.name ?? "Customer"}
            </Text>
            <Text className="text-xs text-gray-500" numberOfLines={1}>
              {order.address}
            </Text>
          </View>
          {order.student.phone && (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:+91${order.student.phone}`)}
              className="w-10 h-10 bg-green-500 rounded-full items-center justify-center"
            >
              <Ionicons name="call" size={16} color="#fff" />
            </TouchableOpacity>
          )}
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
                        done ? "bg-emerald-500" : "bg-gray-200"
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
                          done ? "bg-emerald-500" : "bg-gray-200"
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
                      <Text className="text-xs text-emerald-600 mt-0.5">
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
              <Text className="text-base font-bold text-emerald-600">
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
              advancing ? "bg-emerald-300" : "bg-emerald-500"
            }`}
          >
            <Text className="text-white text-base font-bold">
              {advancing ? "Updating..." : ctaLabel}
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      )}
    </Screen>
  );
}
