import { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { getSeller, Seller, StockStatus } from "../../api/sellers";
import { StockBadge } from "../../components/ui/StockBadge";
import { AQUA, AQUA_LIGHT, GRADIENT_AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

function catalogStockStatus(item: {
  outOfStock?: boolean;
  lowStock?: boolean;
  mediumStock?: boolean;
  stockStatus?: StockStatus;
}): StockStatus | null {
  if (item.stockStatus && item.stockStatus !== "untracked") {
    return item.stockStatus;
  }
  if (item.outOfStock) return "out";
  if (item.lowStock) return "low";
  if (item.mediumStock) return "medium";
  if (item.stockStatus === "ok") return "ok";
  return null;
}

// "HH:MM" (24h) -> "6:00 AM" style label for storefront hours.
function fmtClock(t?: string) {
  if (!t) return "";
  const [hStr, m] = t.split(":");
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h %= 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

export default function SellerDetail() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const sellerId = params.id;

  const fetcher = useCallback(
    () => (sellerId ? getSeller(sellerId) : Promise.reject(new Error("Missing id"))),
    [sellerId]
  );
  // Poll so slot `remaining` stays fresh while the buyer builds a cart.
  const { data: seller, loading, error } = useApi<Seller>(fetcher, {
    enabled: !!sellerId,
    intervalMs: 15000,
  });

  const [cart, setCart] = useState<Record<number, number>>({});
  const items = seller?.items ?? [];
  const pendingJars = seller?.pendingJars ?? 0;

  // Buyers can build a cart when the seller is online (ASAP, only if
  // scheduling is off) OR when scheduling is on with real upcoming slots.
  const schedulingOn = !!seller?.availability?.schedulingEnabled;
  const slots = seller?.slots ?? [];
  const hasOpenSlots = slots.some(
    (s) => s.full !== true && (s.remaining == null || s.remaining > 0)
  );
  const canSchedule = schedulingOn && hasOpenSlots;
  const canAsap = (seller?.isOnline ?? false) && !schedulingOn;
  const canOrder = canAsap || canSchedule;
  const hoursText =
    seller?.availability?.openTime && seller?.availability?.closeTime
      ? `${fmtClock(seller.availability.openTime)} – ${fmtClock(
          seller.availability.closeTime
        )}`
      : null;

  // Highest jar capacity still open across upcoming slots. null = unlimited
  // (ASAP-only seller, or seller set capacityPerSlot to 0).
  const maxSlotJars = useMemo(() => {
    if (!schedulingOn) return null;
    let capped = false;
    let best = 0;
    for (const s of slots) {
      if (s.remaining == null) return null; // unlimited window
      if (s.full || s.remaining <= 0) continue;
      capped = true;
      if (s.remaining > best) best = s.remaining;
    }
    return capped ? best : 0;
  }, [schedulingOn, slots]);

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const cartTotal = items.reduce(
    (sum, item) => sum + (cart[item.jarSize] ?? 0) * item.price,
    0
  );
  const atSlotCap =
    maxSlotJars != null && cartCount >= maxSlotJars;

  function add(size: number, max?: number | null) {
    const currentQty = cart[size] ?? 0;
    const nextQty = currentQty + 1;
    if (max != null && nextQty > max) return; // never exceed available stock

    const nextTotal = cartCount - currentQty + nextQty;

    // Real-time slot capacity from seller's live remaining jars per window.
    if (maxSlotJars != null && nextTotal > maxSlotJars) {
      const msg =
        maxSlotJars <= 0
          ? "All delivery slots are full right now. Please try again later."
          : `This seller accepts up to ${maxSlotJars} jar${
              maxSlotJars === 1 ? "" : "s"
            } in one delivery window right now. Remove some jars or continue to checkout.`;
      Alert.alert("Slot capacity reached", msg, [{ text: "OK" }]);
      toastError({ title: "Slot capacity reached", message: msg });
      return;
    }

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
    if (!seller) return;
    const orderItems = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([jarSize, qty]) => ({ jarSize: Number(jarSize), quantity: qty }));
    router.push({
      pathname: "/(buyer)/checkout",
      params: {
        sellerId: seller._id,
        sellerName: seller.businessName || seller.name || "Seller",
        items: JSON.stringify(orderItems),
      },
    });
  }

  if (loading || !seller) {
    return (
      <Screen>
        <ScreenHeader title="Seller" />
        <View className="flex-1 items-center justify-center">
          {error ? (
            <Text className="text-sm text-red-500">Failed to load seller</Text>
          ) : (
            <ActivityIndicator color={AQUA} />
          )}
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={seller.businessName || seller.name || "Seller"}
        subtitle={
          canAsap
            ? "Online · accepting orders"
            : canSchedule
            ? "Schedule a delivery"
            : schedulingOn
            ? "No open slots right now"
            : "Currently offline"
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <LinearGradient
          colors={GRADIENT_AQUA}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            marginHorizontal: 20,
            marginTop: 16,
            borderRadius: 24,
            padding: 20,
          }}
        >
          <View className="flex-row items-center gap-3 mb-4">
            {seller.avatar ? (
              <Avatar
                uri={seller.avatar}
                name={seller.businessName || seller.name}
                size={64}
                rounded={16}
              />
            ) : (
              <View className="w-16 h-16 bg-white/20 rounded-2xl items-center justify-center">
                <Text className="text-4xl">💧</Text>
              </View>
            )}
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <Ionicons name="star" size={14} color="#fde68a" />
                <Text className="text-white text-sm font-semibold">
                  {seller.rating.toFixed(1)} · {seller.deliveryCount} deliveries
                </Text>
              </View>
              <Text className="text-aqua-100 text-xs mt-1">
                {canAsap
                  ? "🟢 Open · Delivers within 30 min"
                  : canSchedule
                  ? "🔵 Schedule a delivery slot"
                  : schedulingOn
                  ? "🟡 Scheduling only · no slots open"
                  : "🔴 Offline"}
              </Text>
            </View>
          </View>
          <View className="flex-row gap-2 flex-wrap">
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="location-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">{seller.serviceRadiusKm} km radius</Text>
            </View>
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="shield-checkmark-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">Verified</Text>
            </View>
            <View className="bg-white/15 rounded-xl px-3 py-2 flex-row items-center gap-1">
              <Ionicons name="cash-outline" size={12} color="#fff" />
              <Text className="text-white text-xs">Cash on Delivery</Text>
            </View>
          </View>
        </LinearGradient>

        {schedulingOn && canSchedule && (
          <View className="mx-5 mt-4 bg-aqua-50 border border-aqua-100 rounded-2xl p-4 flex-row gap-2">
            <Ionicons name="calendar-outline" size={18} color="#0e7490" />
            <Text className="text-xs text-aqua-800 flex-1">
              This seller only takes scheduled deliveries. Pick a time slot at
              checkout.
              {maxSlotJars != null
                ? ` Up to ${maxSlotJars} jar${
                    maxSlotJars === 1 ? "" : "s"
                  } per window right now.`
                : ""}
            </Text>
          </View>
        )}

        {schedulingOn && atSlotCap && maxSlotJars != null && maxSlotJars > 0 && (
          <View className="mx-5 mt-3 bg-amber-50 border border-amber-100 rounded-2xl p-3 flex-row gap-2">
            <Ionicons name="alert-circle" size={18} color="#d97706" />
            <Text className="text-xs text-amber-800 flex-1">
              Cart is at the max for open slots ({maxSlotJars} jar
              {maxSlotJars === 1 ? "" : "s"}). Remove some to add more, or
              continue to checkout.
            </Text>
          </View>
        )}

        {schedulingOn && !canSchedule && (
          <View className="mx-5 mt-4 bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row gap-2">
            <Ionicons name="alert-circle-outline" size={18} color="#d97706" />
            <Text className="text-xs text-amber-800 flex-1">
              This seller only takes scheduled orders, and no slots are open
              right now. Please try again later.
            </Text>
          </View>
        )}

        {!schedulingOn && !seller.isOnline && (
          <View className="mx-5 mt-4 bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row gap-2">
            <Ionicons name="alert-circle-outline" size={18} color="#d97706" />
            <Text className="text-xs text-amber-800 flex-1">
              This seller is offline right now and isn&apos;t taking orders.
            </Text>
          </View>
        )}

        {pendingJars > 0 && (
          <View className="mx-5 mt-4 bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row gap-3">
            <Ionicons name="cube-outline" size={18} color="#b45309" />
            <View className="flex-1">
              <Text className="text-xs font-bold text-amber-900">
                {pendingJars} empty jar{pendingJars > 1 ? "s" : ""} still with
                you
              </Text>
              <Text className="text-xs text-amber-700 mt-0.5 leading-4">
                From your earlier orders here. Keep ready and hand back at your
                next delivery.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(buyer)/jar-returns")}
                className="mt-2 self-start"
              >
                <Text className="text-xs font-semibold text-amber-900">
                  View jar returns
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Available Items</Text>
          {items.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center">
              <View className="w-14 h-14 rounded-full bg-aqua-100 items-center justify-center mb-3">
                <Ionicons name="cube-outline" size={26} color={AQUA} />
              </View>
              <Text className="text-sm text-gray-600 font-semibold">
                Nothing listed yet
              </Text>
              <Text className="text-xs text-gray-400 mt-1 text-center">
                This seller hasn&apos;t added any bottles or jars, so you
                can&apos;t order from them right now.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(buyer)/nearby")}
                className="bg-aqua-500 rounded-2xl px-5 py-3 mt-4"
              >
                <Text className="text-white text-sm font-semibold">
                  Find other sellers
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="gap-3">
              {items.map((item) => {
                const qty = cart[item.jarSize] ?? 0;
                const soldOut = item.outOfStock === true;
                const max = item.stock ?? null; // null = untracked / unlimited
                const atStockMax = max != null && qty >= max;
                const atMax = atStockMax || atSlotCap;
                return (
                  <View
                    key={item.jarSize}
                    className={`bg-gray-50 rounded-2xl p-4 flex-row items-center gap-3 ${
                      soldOut ? "opacity-60" : ""
                    }`}
                  >
                    <View className="w-12 h-12 bg-aqua-100 rounded-xl items-center justify-center">
                      <Text className="text-xl">💧</Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-gray-900">{item.title}</Text>
                      <Text className="text-xs text-gray-400">{item.desc}</Text>
                      <Text className="text-sm font-bold text-aqua-600 mt-1">₹{item.price}</Text>
                      {(() => {
                        const st = catalogStockStatus(item);
                        if (!st) return null;
                        return (
                          <View className="mt-1 self-start">
                            <StockBadge
                              status={soldOut ? "out" : st}
                              stock={item.stock}
                              buyer
                            />
                          </View>
                        );
                      })()}
                    </View>
                    {soldOut ? (
                      <View className="rounded-xl px-4 py-2 bg-gray-200">
                        <Text className="text-gray-500 text-xs font-semibold">
                          Sold out
                        </Text>
                      </View>
                    ) : qty === 0 ? (
                      <TouchableOpacity
                        disabled={!canOrder || atSlotCap}
                        onPress={() => add(item.jarSize, max)}
                        className={`rounded-xl px-4 py-2 ${
                          canOrder && !atSlotCap ? "bg-aqua-500" : "bg-gray-300"
                        }`}
                      >
                        <Text className="text-white text-xs font-semibold">ADD</Text>
                      </TouchableOpacity>
                    ) : (
                      <View className="flex-row items-center bg-white border border-aqua-500 rounded-xl">
                        <TouchableOpacity onPress={() => sub(item.jarSize)} className="px-3 py-2">
                          <Ionicons name="remove" size={16} color={AQUA} />
                        </TouchableOpacity>
                        <Text className="text-sm font-bold text-aqua-600 px-2">{qty}</Text>
                        <TouchableOpacity
                          disabled={atMax}
                          onPress={() => add(item.jarSize, max)}
                          className="px-3 py-2"
                        >
                          <Ionicons
                            name="add"
                            size={16}
                            color={atMax ? AQUA_LIGHT : AQUA}
                          />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View className="px-5 mt-6 mb-32">
          <Text className="text-base font-bold text-gray-900 mb-3">About</Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="time-outline" size={14} color="#6b7280" />
              <Text className="text-xs text-gray-600">
                {canAsap
                  ? hoursText
                    ? `Open now · ${hoursText}`
                    : "Open now"
                  : canSchedule
                  ? hoursText
                    ? `Scheduled ${hoursText}`
                    : "Scheduling available"
                  : schedulingOn
                  ? "No open slots"
                  : "Offline"}
              </Text>
            </View>
            {seller.phone ? (
              <View className="flex-row items-center gap-2">
                <Ionicons name="call-outline" size={14} color="#6b7280" />
                <Text className="text-xs text-gray-600">+91 {seller.phone}</Text>
              </View>
            ) : null}
            <View className="flex-row items-center gap-2">
              <Ionicons name="cash-outline" size={14} color="#6b7280" />
              <Text className="text-xs text-gray-600">Cash on Delivery</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {cartCount > 0 && canOrder && (
        <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={goToCheckout}
            className="bg-aqua-500 rounded-2xl px-5 py-4 flex-row items-center justify-between"
          >
            <Text className="text-white text-sm font-semibold">
              {cartCount} item{cartCount > 1 ? "s" : ""} · ₹{cartTotal}
            </Text>
            <View className="flex-row items-center gap-1">
              <Text className="text-white text-sm font-bold">
                {canAsap ? "Checkout" : "Schedule"}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>
      )}
    </Screen>
  );
}
