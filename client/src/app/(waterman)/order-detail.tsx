import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import {
  getOrder,
  Order,
  paymentLabel,
  updateOrderStatus,
  statusLabel,
} from "../../api/orders";

export default function WatermanOrderDetail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const orderId = params.id;
  const [acting, setActing] = useState<"accept" | "decline" | null>(null);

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

  async function accept() {
    if (!order) return;
    try {
      setActing("accept");
      await updateOrderStatus(order._id, "accepted");
      router.replace({
        pathname: "/(waterman)/delivery-flow",
        params: { id: order._id },
      });
    } catch (e: any) {
      Alert.alert("Couldn't accept", e?.response?.data?.error ?? "Try again");
    } finally {
      setActing(null);
    }
  }

  async function decline() {
    if (!order) return;
    Alert.alert("Decline order?", "The customer will be notified.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: async () => {
          try {
            setActing("decline");
            await updateOrderStatus(order._id, "declined");
            router.back();
          } catch (e: any) {
            Alert.alert(
              "Couldn't decline",
              e?.response?.data?.error ?? "Try again"
            );
          } finally {
            setActing(null);
          }
        },
      },
    ]);
  }

  if (loading && !order) {
    return (
      <Screen>
        <ScreenHeader title="Order" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#10b981" />
        </View>
      </Screen>
    );
  }

  if (error || !order) {
    return (
      <Screen>
        <ScreenHeader title="Order" />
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

  const isPending = order.status === "pending";
  const totalJars = order.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <Screen>
      <ScreenHeader
        title={`Order #${order._id.slice(-5).toUpperCase()}`}
        subtitle={statusLabel(order.status)}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Customer card */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4">
          <View className="flex-row items-center gap-3">
            <View className="w-12 h-12 bg-emerald-100 rounded-2xl items-center justify-center">
              <Ionicons name="person" size={20} color="#10b981" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-gray-900">
                {order.student.name ?? "Customer"}
              </Text>
              <Text className="text-xs text-gray-400">
                +91 {order.student.phone}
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
        </View>

        {/* Address */}
        <View className="mx-5 mt-3 bg-amber-50 rounded-2xl p-4">
          <View className="flex-row items-start gap-3">
            <View className="w-10 h-10 bg-amber-500 rounded-xl items-center justify-center">
              <Ionicons name="location" size={18} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-gray-900">
                Delivery Address
              </Text>
              <Text className="text-xs text-gray-600 mt-1">{order.address}</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`
              )
            }
            className="bg-amber-500 rounded-xl py-2 items-center mt-3"
          >
            <Text className="text-white text-xs font-semibold">Open in Maps</Text>
          </TouchableOpacity>
        </View>

        {/* Order items */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Order Items</Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-3">
            {order.items.map((i) => (
              <View
                key={i.jarSize}
                className="flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-2">
                  <Text className="text-xs font-semibold text-emerald-700 bg-emerald-100 rounded-md px-2 py-0.5">
                    {i.quantity}×
                  </Text>
                  <Text className="text-sm text-gray-800">{i.title}</Text>
                </View>
                <Text className="text-sm font-semibold text-gray-900">
                  ₹{i.pricePerJar * i.quantity}
                </Text>
              </View>
            ))}
            <View className="h-px bg-gray-200" />
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Subtotal</Text>
              <Text className="text-xs text-gray-700">₹{order.subtotal}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Delivery fee</Text>
              <Text className="text-xs font-semibold text-emerald-600">
                {order.deliveryFee > 0 ? `₹${order.deliveryFee}` : "Free"}
              </Text>
            </View>
            <View className="flex-row items-center justify-between pt-1 border-t border-gray-200">
              <Text className="text-sm font-bold text-gray-900">
                Customer pays (your earnings)
              </Text>
              <Text className="text-base font-bold text-emerald-600">
                ₹{order.total}
              </Text>
            </View>
          </View>
        </View>

        {/* Payment */}
        <View className="px-5 mt-4 mb-32">
          <View className="bg-orange-50 rounded-2xl p-4 flex-row items-center gap-3">
            <Ionicons
              name={
                order.paymentMethod === "upi"
                  ? "phone-portrait-outline"
                  : order.paymentMethod === "qr"
                  ? "qr-code-outline"
                  : "cash-outline"
              }
              size={20}
              color="#ea580c"
            />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-gray-900">
                {paymentLabel(order.paymentMethod)}
              </Text>
              <Text className="text-xs text-gray-500">
                Collect ₹{order.total} from customer on delivery
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky action buttons */}
      {isPending ? (
        <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 flex-row gap-2">
          <TouchableOpacity
            disabled={!!acting}
            onPress={decline}
            className="flex-1 border border-red-200 rounded-2xl py-4 items-center"
          >
            <Text className="text-red-500 font-semibold text-sm">
              {acting === "decline" ? "Declining..." : "Decline"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!!acting}
            onPress={accept}
            className={`flex-1 rounded-2xl py-4 items-center ${
              acting ? "bg-emerald-300" : "bg-emerald-500"
            }`}
          >
            <Text className="text-white font-semibold text-sm">
              {acting === "accept" ? "Accepting..." : "Accept Order"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : order.status === "accepted" || order.status === "out_for_delivery" ? (
        <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              router.replace({
                pathname: "/(waterman)/delivery-flow",
                params: { id: order._id },
              })
            }
            className="bg-emerald-500 rounded-2xl py-4 items-center"
          >
            <Text className="text-white font-semibold text-sm">
              Open Delivery Flow
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </Screen>
  );
}
