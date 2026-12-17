import { useCallback, useMemo } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useAuth } from "../../lib/auth-context";
import { useApi } from "../../lib/useApi";
import { useOrderEvents } from "../../lib/socket";
import { useReorder } from "../../lib/reorder";
import {
  listMyOrders,
  Order,
  isActive,
  jarCount,
  statusLabel,
  statusColor,
} from "../../api/orders";
import { AQUA, AMBER, GREEN, VIOLET } from "../../lib/theme";

const HERO_BANNER = require("../../../assets/hero-banner.png");
const EMPTY_BOX = require("../../../assets/empty-box.png");

// Bottom trust strip — static, mirrors the mockup (Secure Payment swapped
// for Cash on Delivery since the app is COD-only).
const TRUST_BADGES = [
  { icon: "water-outline" as const, color: AQUA, title: "100% Pure", sub: "RO Purified Water" },
  { icon: "bicycle-outline" as const, color: GREEN, title: "Fast Delivery", sub: "On time, every time" },
  { icon: "cash-outline" as const, color: AMBER, title: "Cash on Delivery", sub: "Pay at your door" },
  { icon: "headset-outline" as const, color: VIOLET, title: "24x7 Support", sub: "We're here to help" },
];

function fmtDate(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (sameDay(d, today)) return `Today, ${time}`;
  if (sameDay(d, yest)) return `Yesterday, ${time}`;
  return d.toLocaleDateString([], { day: "2-digit", month: "short" });
}

export default function BuyerHome() {
  const { user, avatarUri, refreshUser } = useAuth();
  const router = useRouter();
  const { promptReorder, busyId } = useReorder();

  // Hero banner sizes dynamically off the live window width (updates on
  // rotation / different devices), keeping the source image's 2:1 ratio.
  const { width } = useWindowDimensions();
  const bannerWidth = width - 40; // matches the mx-5 (20px each side)
  const bannerHeight = bannerWidth / (1024 / 512);

  const ordersFetcher = useCallback(() => listMyOrders(), []);
  // Real-time: live socket events drive updates; polling is a 30s safety net.
  const { data: orders, loading, refetch } = useApi<Order[]>(ordersFetcher, {
    intervalMs: 30000,
  });
  useOrderEvents(refetch);

  useFocusEffect(
    useCallback(() => {
      refreshUser();
      refetch();
    }, [refreshUser, refetch])
  );

  const defaultAddress = useMemo(() => {
    const list = user?.addresses ?? [];
    return list.find((a) => a.isDefault) ?? list[0];
  }, [user?.addresses]);

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  const recent = (orders ?? []).slice(0, 3);
  const lastOrder = (orders ?? [])[0];
  const hasActiveOrder = (orders ?? []).some((o) => isActive(o.status));

  // Single accent palette: aqua tint + aqua icon; labels differentiate.
  const circleActions = [
    {
      icon: "water-outline" as const,
      label: "Water Jars",
      onPress: () => router.push("/(buyer)/nearby"),
    },
    {
      icon: "sync-outline" as const,
      label: "Jar Returns",
      onPress: () => router.push("/(buyer)/jar-returns" as any),
    },
    {
      icon: "time-outline" as const,
      label: "Order Again",
      onPress: () =>
        lastOrder ? promptReorder(lastOrder) : router.push("/(buyer)/nearby"),
    },
    {
      icon: "calendar-outline" as const,
      label: "Schedule",
      onPress: () => router.push("/(buyer)/nearby"),
    },
  ];

  return (
    <Screen>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading && !orders}
            onRefresh={() => {
              refetch();
              refreshUser();
            }}
          />
        }
      >
        {/* ── Header: address (left) + bell & avatar (right) ─────────── */}
        <View className="px-5 pt-3 pb-4 flex-row items-center justify-between">
          <TouchableOpacity
            className="flex-row items-center gap-2 flex-1 mr-3"
            onPress={() => router.push("/(buyer)/addresses")}
            activeOpacity={0.7}
          >
            <View className="w-9 h-9 rounded-full bg-aqua-50 items-center justify-center">
              <Ionicons name="location" size={18} color={AQUA} />
            </View>
            <View className="flex-1">
              <Text className="text-[11px] text-gray-400 font-medium">
                Deliver to
              </Text>
              <View className="flex-row items-center gap-1">
                <Text
                  className="text-sm font-bold text-gray-900"
                  numberOfLines={1}
                >
                  {defaultAddress
                    ? `${defaultAddress.label} · ${defaultAddress.line}`
                    : "Add delivery address"}
                </Text>
                <Ionicons name="chevron-down" size={14} color="#374151" />
              </View>
            </View>
          </TouchableOpacity>

          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => router.push("/(buyer)/notifications")}
              className="w-10 h-10 rounded-full bg-gray-50 items-center justify-center"
            >
              <Ionicons name="notifications-outline" size={20} color="#374151" />
              {hasActiveOrder && (
                <View className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-red-500" />
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push("/(buyer)/profile")}>
              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={{ width: 40, height: 40, borderRadius: 999 }}
                />
              ) : (
                <View className="w-10 h-10 rounded-full bg-aqua-500 items-center justify-center">
                  <Text className="text-white font-bold text-sm">
                    {initials}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Hero banner (single, tappable) ─────────────────────────── */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push("/(buyer)/nearby")}
          className="mx-5 mb-6"
          style={{ borderRadius: 24, overflow: "hidden" }}
        >
          <Image
            source={HERO_BANNER}
            style={{ width: bannerWidth, height: bannerHeight }}
            resizeMode="cover"
          />
        </TouchableOpacity>

        {/* ── Circular actions row ───────────────────────────────────── */}
        <View className="px-5 mb-8 flex-row justify-between">
          {circleActions.map((action) => (
            <TouchableOpacity
              key={action.label}
              activeOpacity={0.75}
              onPress={action.onPress}
              className="items-center gap-1.5"
              style={{ width: 64 }}
            >
              <View className="w-14 h-14 rounded-full items-center justify-center bg-aqua-50">
                {action.label === "Order Again" && busyId ? (
                  <ActivityIndicator size="small" color={AQUA} />
                ) : (
                  <Ionicons name={action.icon} size={24} color={AQUA} />
                )}
              </View>
              <Text className="text-[11px] font-semibold text-gray-700 text-center">
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Recent Orders ──────────────────────────────────────────── */}
        <View className="px-5 mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">
              Recent Orders
            </Text>
            <TouchableOpacity onPress={() => router.push("/(buyer)/orders")}>
              <Text className="text-sm font-medium text-aqua-600">
                See all ›
              </Text>
            </TouchableOpacity>
          </View>

          {recent.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-6 items-center">
              <Image
                source={EMPTY_BOX}
                style={{ width: 72, height: 72, marginBottom: 8 }}
                resizeMode="contain"
              />
              <Text className="text-sm text-gray-500 font-medium">
                No orders yet
              </Text>
              <Text className="text-xs text-gray-400 mt-1">
                Tap "Order Now" to place your first order.
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {recent.map((order) => {
                const s = statusColor(order.status);
                const totalJars = jarCount(order);
                return (
                  <TouchableOpacity
                    key={order._id}
                    activeOpacity={0.8}
                    onPress={() =>
                      router.push({
                        pathname: "/(buyer)/order-detail",
                        params: { id: order._id },
                      })
                    }
                    className="bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-3 flex-1">
                      <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
                        <Ionicons name="water" size={18} color={AQUA} />
                      </View>
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-gray-800">
                          {totalJars} Jar{totalJars > 1 ? "s" : ""} · ₹
                          {order.total}
                        </Text>
                        <Text className="text-xs text-gray-400">
                          {fmtDate(order.createdAt)}
                        </Text>
                      </View>
                    </View>
                    <View
                      className="rounded-full px-3 py-1"
                      style={{ backgroundColor: s.bg }}
                    >
                      <Text
                        className="text-xs font-semibold"
                        style={{ color: s.text }}
                      >
                        {statusLabel(order.status)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* ── Trust badges ───────────────────────────────────────────── */}
        <View className="mx-5 mb-10 bg-white border border-gray-100 rounded-2xl p-4 flex-row flex-wrap">
          {TRUST_BADGES.map((b) => (
            <View
              key={b.title}
              className="w-1/2 flex-row items-center gap-2 py-2"
            >
              <View
                className="w-9 h-9 rounded-full items-center justify-center"
                style={{ backgroundColor: b.color + "1a" }}
              >
                <Ionicons name={b.icon} size={17} color={b.color} />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-gray-800">
                  {b.title}
                </Text>
                <Text className="text-[10px] text-gray-400" numberOfLines={1}>
                  {b.sub}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}
