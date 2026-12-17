import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { getWaterman, Waterman } from "../../api/watermen";

export default function WatermanDetail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const watermanId = params.id;

  const fetcher = useCallback(
    () => (watermanId ? getWaterman(watermanId) : Promise.reject(new Error("Missing id"))),
    [watermanId]
  );
  const { data: waterman, loading, error } = useApi<Waterman>(fetcher, {
    enabled: !!watermanId,
  });

  const [cart, setCart] = useState<Record<number, number>>({});
  const items = waterman?.items ?? [];

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = items.reduce(
    (sum, item) => sum + (cart[item.jarSize] ?? 0) * item.price,
    0
  );

  function add(size: number) {
    setCart((c) => ({ ...c, [size]: (c[size] ?? 0) + 1 }));
  }
  function sub(size: number) {
    setCart((c) => {
      const next = (c[size] ?? 0) - 1;
      if (next <= 0) {
        const { [size]: _, ...rest } = c;
        return rest;
      }
      return { ...c, [size]: next };
    });
  }

  function goToCheckout() {
    if (!waterman) return;
    const orderItems = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([jarSize, qty]) => ({ jarSize: Number(jarSize), quantity: qty }));
    router.push({
      pathname: "/(student)/checkout",
      params: {
        watermanId: waterman._id,
        watermanName: waterman.businessName || waterman.name || "Waterman",
        items: JSON.stringify(orderItems),
      },
    });
  }

  if (loading || !waterman) {
    return (
      <Screen>
        <ScreenHeader title="Waterman" />
        <View className="flex-1 items-center justify-center">
          {error ? (
            <Text className="text-sm text-red-500">Failed to load waterman</Text>
          ) : (
            <ActivityIndicator color="#3b82f6" />
          )}
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={waterman.businessName || waterman.name || "Waterman"}
        subtitle={waterman.isOnline ? "Online · accepting orders" : "Currently offline"}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <View className="mx-5 mt-4 bg-blue-500 rounded-3xl p-5">
          <View className="flex-row items-center gap-3 mb-4">
            <View className="w-16 h-16 bg-white/20 rounded-2xl items-center justify-center">
              <Text className="text-4xl">💧</Text>
            </View>
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <Ionicons name="star" size={14} color="#fde68a" />
                <Text className="text-white text-sm font-semibold">
                  {waterman.rating.toFixed(1)} · {waterman.deliveryCount} deliveries
                </Text>
              </View>
              <Text className="text-blue-100 text-xs mt-1">
                {waterman.isOnline ? "🟢 Open · Delivers within 30 min" : "🔴 Offline"}
              </Text>
            </View>
          </View>
          <View className="flex-row gap-2 flex-wrap">
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="location-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">{waterman.serviceRadiusKm} km radius</Text>
            </View>
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="shield-checkmark-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">Verified</Text>
            </View>
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="cash-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">COD · UPI · QR</Text>
            </View>
          </View>
        </View>

        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Available Items</Text>
          <View className="gap-3">
            {items.map((item) => {
              const qty = cart[item.jarSize] ?? 0;
              return (
                <View
                  key={item.jarSize}
                  className="bg-gray-50 rounded-2xl p-4 flex-row items-center gap-3"
                >
                  <View className="w-12 h-12 bg-blue-100 rounded-xl items-center justify-center">
                    <Text className="text-xl">💧</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-gray-900">{item.title}</Text>
                    <Text className="text-xs text-gray-400">{item.desc}</Text>
                    <Text className="text-sm font-bold text-blue-500 mt-1">₹{item.price}</Text>
                  </View>
                  {qty === 0 ? (
                    <TouchableOpacity
                      disabled={!waterman.isOnline}
                      onPress={() => add(item.jarSize)}
                      className={`rounded-xl px-4 py-2 ${
                        waterman.isOnline ? "bg-blue-500" : "bg-gray-300"
                      }`}
                    >
                      <Text className="text-white text-xs font-semibold">ADD</Text>
                    </TouchableOpacity>
                  ) : (
                    <View className="flex-row items-center bg-white border border-blue-500 rounded-xl">
                      <TouchableOpacity onPress={() => sub(item.jarSize)} className="px-3 py-2">
                        <Ionicons name="remove" size={16} color="#3b82f6" />
                      </TouchableOpacity>
                      <Text className="text-sm font-bold text-blue-500 px-2">{qty}</Text>
                      <TouchableOpacity onPress={() => add(item.jarSize)} className="px-3 py-2">
                        <Ionicons name="add" size={16} color="#3b82f6" />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        <View className="px-5 mt-6 mb-32">
          <Text className="text-base font-bold text-gray-900 mb-3">About</Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="time-outline" size={14} color="#6b7280" />
              <Text className="text-xs text-gray-600">
                {waterman.isOnline ? "Open now · 6:00 AM – 10:00 PM" : "Offline"}
              </Text>
            </View>
            {waterman.phone ? (
              <View className="flex-row items-center gap-2">
                <Ionicons name="call-outline" size={14} color="#6b7280" />
                <Text className="text-xs text-gray-600">+91 {waterman.phone}</Text>
              </View>
            ) : null}
            <View className="flex-row items-center gap-2">
              <Ionicons name="cash-outline" size={14} color="#6b7280" />
              <Text className="text-xs text-gray-600">Cash · UPI · QR accepted</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {cartCount > 0 && waterman.isOnline && (
        <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={goToCheckout}
            className="bg-blue-500 rounded-2xl px-5 py-4 flex-row items-center justify-between"
          >
            <Text className="text-white text-sm font-semibold">
              {cartCount} item{cartCount > 1 ? "s" : ""} · ₹{cartTotal}
            </Text>
            <View className="flex-row items-center gap-1">
              <Text className="text-white text-sm font-bold">Checkout</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>
      )}
    </Screen>
  );
}
