import { useCallback, useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
  Alert,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Screen } from "../../components/ui/Screen";
import { DeliveryBadge } from "../../components/ui/DeliveryBadge";
import { Avatar } from "../../components/ui/Avatar";
import { useAuth } from "../../lib/auth-context";
import { useApi } from "../../lib/useApi";
import { useOrderEvents, usePickupEvents } from "../../lib/socket";
import {
  listIncoming,
  listMyOrders,
  Order,
  updateOrderStatus,
  statusLabel,
  statusColor,
  jarCount,
} from "../../api/orders";
import {
  getMyStats,
  setOnline,
  listMyProducts,
  isOut,
  isLow,
  getStockStatus,
  stockStatusLabel,
  SellerStats,
  SellerProduct,
} from "../../api/sellers";
import { listIncomingPickups, Pickup } from "../../api/pickups";
import { AQUA, AMBER, GREEN, VIOLET, GRADIENT_AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

// Seller landing hero (Paani Wala partner banner). Buyer keeps hero-banner.png.
const HERO_BANNER = require("../../../assets/Seller-hero.png");
const EMPTY_BOX = require("../../../assets/empty-box.png");

// Same trust-strip pattern as buyer home — seller-flavoured copy.
const TRUST_BADGES = [
  { icon: "flash-outline" as const, color: AQUA, title: "Go Online", sub: "Get orders instantly" },
  { icon: "cash-outline" as const, color: AMBER, title: "COD Collect", sub: "Cash at the door" },
  { icon: "cube-outline" as const, color: GREEN, title: "Stock Ready", sub: "Keep jars topped up" },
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

export default function SellerDashboard() {
  const { user, avatarUri, refreshUser } = useAuth();
  const router = useRouter();
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [itemsBannerDismissed, setItemsBannerDismissed] = useState(false);

  const { width } = useWindowDimensions();
  const bannerWidth = width - 40;
  // Seller-hero.png is 1774×887 (2:1)
  const bannerHeight = bannerWidth / 2;

  const incomingFetcher = useCallback(() => listIncoming(), []);
  const statsFetcher = useCallback(() => getMyStats(), []);
  const ordersFetcher = useCallback(() => listMyOrders(), []);
  const productsFetcher = useCallback(() => listMyProducts(), []);
  const pickupsFetcher = useCallback(() => listIncomingPickups(), []);

  const {
    data: incoming,
    refetch: refetchIncoming,
    loading: loadingIncoming,
  } = useApi<Order[]>(incomingFetcher, { intervalMs: 30000 });

  const { data: stats, refetch: refetchStats } = useApi<SellerStats>(
    statsFetcher,
    { intervalMs: 30000 }
  );

  const { data: allOrders, refetch: refetchAll } = useApi<Order[]>(
    ordersFetcher,
    { intervalMs: 30000 }
  );

  const { data: products, refetch: refetchProducts } = useApi<SellerProduct[]>(
    productsFetcher,
    { intervalMs: 60000 }
  );

  const { data: pickups, refetch: refetchPickups } = useApi<Pickup[]>(
    pickupsFetcher,
    { intervalMs: 60000 }
  );

  usePickupEvents(refetchPickups);

  useOrderEvents(
    useCallback(() => {
      refetchIncoming();
      refetchStats();
      refetchAll();
    }, [refetchIncoming, refetchStats, refetchAll])
  );

  useFocusEffect(
    useCallback(() => {
      refreshUser();
      refetchIncoming();
      refetchStats();
      refetchAll();
      refetchProducts();
      refetchPickups();
    }, [
      refreshUser,
      refetchIncoming,
      refetchStats,
      refetchAll,
      refetchProducts,
      refetchPickups,
    ])
  );

  const lowStockItems = (products ?? []).filter((p) => isOut(p) || isLow(p));
  // With nothing listed, both the storefront and the order API refuse to serve
  // this seller, so they're effectively invisible. Gated on a resolved fetch so
  // the warning doesn't flash before products load.
  const hasNoItems = products != null && products.length === 0;
  // Buyers waiting on an answer about collecting their empty jars.
  const newPickups = (pickups ?? []).filter((p) => p.status === "pending");
  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "W";

  const isOnline = user?.isOnline ?? false;
  const today = stats?.today;
  const week = stats?.week;
  const pending = stats?.pending ?? 0;
  const hasIncoming = (incoming ?? []).length > 0;

  const activeOrders = (allOrders ?? []).filter((o) =>
    ["accepted", "out_for_delivery"].includes(o.status)
  );
  // Home list: new first, then active — same compact card style as buyer.
  const homeOrders = [...(incoming ?? []), ...activeOrders].slice(0, 4);

  async function toggleOnline() {
    try {
      setTogglingOnline(true);
      await setOnline(!user?.isOnline);
      await refreshUser();
    } catch (err: any) {
      toastError({ title: "Couldn't update", message: err?.message ?? "Try again" });
    } finally {
      setTogglingOnline(false);
    }
  }

  async function quickAccept(orderId: string) {
    try {
      setActingOn(orderId);
      await updateOrderStatus(orderId, "accepted");
      await Promise.all([refetchIncoming(), refetchStats(), refetchAll()]);
    } catch (e: any) {
      toastError({
        title: "Couldn't accept",
        message: e?.response?.data?.error ?? "Try again",
      });
    } finally {
      setActingOn(null);
    }
  }

  async function quickDecline(orderId: string) {
    Alert.alert("Decline order?", "The customer will be notified.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: async () => {
          try {
            setActingOn(orderId);
            await updateOrderStatus(orderId, "declined");
            await Promise.all([refetchIncoming(), refetchStats()]);
          } catch (e: any) {
            toastError({
              title: "Couldn't decline",
              message: e?.response?.data?.error ?? "Try again",
            });
          } finally {
            setActingOn(null);
          }
        },
      },
    ]);
  }

  const circleActions = [
    {
      icon: "cube-outline" as const,
      label: "Inventory",
      onPress: () => router.push("/(seller)/inventory"),
    },
    {
      icon: "map-outline" as const,
      label: "Service Area",
      onPress: () => router.push("/(seller)/service-area"),
    },
    {
      icon: "cash-outline" as const,
      label: "Earnings",
      onPress: () => router.push("/(seller)/earnings"),
    },
    {
      icon: isOnline
        ? ("pause-outline" as const)
        : ("play-outline" as const),
      label: isOnline ? "Go Offline" : "Go Online",
      onPress: toggleOnline,
    },
  ];

  return (
    <Screen>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loadingIncoming && !incoming}
            onRefresh={() => {
              refreshUser();
              refetchIncoming();
              refetchStats();
              refetchAll();
              refetchProducts();
              refetchPickups();
            }}
          />
        }
      >
        {/* ── Header: business (left) + bell & avatar (right) ─────────── */}
        <View className="px-5 pt-3 pb-4 flex-row items-center justify-between">
          <TouchableOpacity
            className="flex-row items-center gap-2 flex-1 mr-3"
            onPress={() => router.push("/(seller)/service-area")}
            activeOpacity={0.7}
          >
            <View className="w-9 h-9 rounded-full bg-aqua-50 items-center justify-center">
              <Ionicons
                name={isOnline ? "radio-button-on" : "radio-button-off"}
                size={18}
                color={isOnline ? AQUA : "#9ca3af"}
              />
            </View>
            <View className="flex-1">
              <Text className="text-[11px] text-gray-400 font-medium">
                {isOnline ? "Online · accepting orders" : "Offline · not visible"}
              </Text>
              <View className="flex-row items-center gap-1">
                <Text
                  className="text-sm font-bold text-gray-900"
                  numberOfLines={1}
                >
                  {user?.businessName || user?.name || "Your business"}
                </Text>
                <Ionicons name="chevron-down" size={14} color="#374151" />
              </View>
            </View>
          </TouchableOpacity>

          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => router.push("/(seller)/notifications")}
              className="w-10 h-10 rounded-full bg-gray-50 items-center justify-center"
            >
              <Ionicons name="notifications-outline" size={20} color="#374151" />
              {hasIncoming && (
                <View className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-red-500" />
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push("/(seller)/profile")}>
              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={{ width: 40, height: 40, borderRadius: 999 }}
                />
              ) : (
                <View className="w-10 h-10 rounded-full bg-aqua-500 items-center justify-center">
                  <Text className="text-white font-bold text-sm">{initials}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Seller hero (Paani Wala brand banner — same language as buyer) ─ */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={toggleOnline}
          disabled={togglingOnline}
          className="mx-5 mb-4"
          style={{ borderRadius: 24, overflow: "hidden" }}
          accessibilityLabel={
            isOnline ? "Go offline" : "Go online to receive orders"
          }
        >
          <Image
            source={HERO_BANNER}
            style={{ width: bannerWidth, height: bannerHeight }}
            resizeMode="cover"
          />
        </TouchableOpacity>

        {/* Empty inventory — a harder block than low stock: nothing is orderable */}
        {hasNoItems && !itemsBannerDismissed && (
          <View className="mx-5 mb-5 bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row items-center gap-3">
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push("/(seller)/inventory")}
              className="flex-1 flex-row items-center gap-3"
            >
              <View className="w-10 h-10 bg-amber-100 rounded-xl items-center justify-center">
                <Ionicons name="cube-outline" size={20} color="#d97706" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-amber-800">
                  No items listed yet
                </Text>
                <Text className="text-xs text-amber-700 mt-0.5">
                  Buyers can&apos;t order from you until you add your bottles
                  and jars.
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setItemsBannerDismissed(true)}
              hitSlop={8}
              accessibilityLabel="Dismiss"
              className="w-7 h-7 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={16} color="#b45309" />
            </TouchableOpacity>
          </View>
        )}

        {/* Empty-jar pickups waiting on an answer */}
        {newPickups.length > 0 && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/(seller)/jar-pickups")}
            className="mx-5 mb-5 bg-aqua-50 border border-aqua-100 rounded-2xl p-4 flex-row items-center gap-3"
          >
            <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
              <Ionicons name="sync" size={20} color={AQUA} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-aqua-800">
                {newPickups.length} jar pickup
                {newPickups.length > 1 ? "s" : ""} requested
              </Text>
              <Text className="text-xs text-aqua-700 mt-0.5" numberOfLines={1}>
                {newPickups
                  .map(
                    (p) =>
                      `${p.buyer.name ?? "Customer"} (${p.jarsRequested})`
                  )
                  .join(" · ")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={AQUA} />
          </TouchableOpacity>
        )}

        {/* Stock alert — out (red) takes priority over low (amber) */}
        {lowStockItems.length > 0 && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/(seller)/inventory")}
            className={`mx-5 mb-5 border rounded-2xl p-4 flex-row items-center gap-3 ${
              lowStockItems.some((p) => isOut(p))
                ? "bg-red-50 border-red-100"
                : "bg-amber-50 border-amber-100"
            }`}
          >
            <View
              className={`w-10 h-10 rounded-xl items-center justify-center ${
                lowStockItems.some((p) => isOut(p))
                  ? "bg-red-100"
                  : "bg-amber-100"
              }`}
            >
              <Ionicons
                name="alert-circle"
                size={20}
                color={
                  lowStockItems.some((p) => isOut(p)) ? "#dc2626" : "#d97706"
                }
              />
            </View>
            <View className="flex-1">
              <Text
                className={`text-sm font-bold ${
                  lowStockItems.some((p) => isOut(p))
                    ? "text-red-800"
                    : "text-amber-800"
                }`}
              >
                {lowStockItems.some((p) => isOut(p))
                  ? `${lowStockItems.filter((p) => isOut(p)).length} item${
                      lowStockItems.filter((p) => isOut(p)).length > 1
                        ? "s"
                        : ""
                    } out of stock`
                  : `${lowStockItems.length} item${
                      lowStockItems.length > 1 ? "s" : ""
                    } low on stock`}
              </Text>
              <Text
                className={`text-xs mt-0.5 ${
                  lowStockItems.some((p) => isOut(p))
                    ? "text-red-700"
                    : "text-amber-700"
                }`}
                numberOfLines={1}
              >
                {lowStockItems
                  .map((p) => {
                    const st = getStockStatus(p);
                    return `${p.title} (${
                      st === "out" ? "out" : stockStatusLabel(st, p.stock)
                    })`;
                  })
                  .join(" · ")}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={
                lowStockItems.some((p) => isOut(p)) ? "#dc2626" : "#d97706"
              }
            />
          </TouchableOpacity>
        )}

        {/* ── Circular actions (same as buyer) ───────────────────────── */}
        <View className="px-5 mb-8 flex-row justify-between">
          {circleActions.map((action) => (
            <TouchableOpacity
              key={action.label}
              activeOpacity={0.75}
              onPress={action.onPress}
              disabled={action.label.includes("Online") && togglingOnline}
              className="items-center gap-1.5"
              style={{ width: 64 }}
            >
              <View className="w-14 h-14 rounded-full items-center justify-center bg-aqua-50">
                <Ionicons name={action.icon} size={24} color={AQUA} />
              </View>
              <Text className="text-[11px] font-semibold text-gray-700 text-center">
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Today's stats as a single white card (buyer trust-card feel) */}
        <View className="mx-5 mb-6 bg-white border border-gray-100 rounded-2xl p-4 flex-row">
          <View className="flex-1 items-center">
            <Text className="text-xl font-bold text-gray-900">
              {today?.deliveries ?? 0}
            </Text>
            <Text className="text-[11px] text-gray-500">Deliveries</Text>
          </View>
          <View className="w-px bg-gray-100" />
          <View className="flex-1 items-center">
            <Text className="text-xl font-bold text-gray-900">{pending}</Text>
            <Text className="text-[11px] text-gray-500">Pending</Text>
          </View>
          <View className="w-px bg-gray-100" />
          <View className="flex-1 items-center">
            <Text className="text-xl font-bold text-gray-900">
              ₹{today?.earnings ?? 0}
            </Text>
            <Text className="text-[11px] text-gray-500">Today</Text>
          </View>
          <View className="w-px bg-gray-100" />
          <View className="flex-1 items-center">
            <Text className="text-xl font-bold text-gray-900">
              ₹{week?.earnings ?? 0}
            </Text>
            <Text className="text-[11px] text-gray-500">Week</Text>
          </View>
        </View>

        {/* ── Orders (buyer-style white border cards) ─────────────────── */}
        <View className="px-5 mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">
              Incoming & Active
            </Text>
            <TouchableOpacity onPress={() => router.push("/(seller)/orders")}>
              <Text className="text-sm font-medium text-aqua-600">See all ›</Text>
            </TouchableOpacity>
          </View>

          {homeOrders.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-6 items-center">
              <Image
                source={EMPTY_BOX}
                style={{ width: 72, height: 72, marginBottom: 8 }}
                resizeMode="contain"
              />
              <Text className="text-sm text-gray-500 font-medium">
                No orders right now
              </Text>
              <Text className="text-xs text-gray-400 mt-1 text-center">
                {isOnline
                  ? "Waiting for customers nearby…"
                  : "Go online so buyers can find you."}
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {homeOrders.map((order) => {
                const s = statusColor(order.status);
                const totalJars = jarCount(order);
                const isNew = order.status === "pending";
                const isActing = actingOn === order._id;
                return (
                  <TouchableOpacity
                    key={order._id}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push({
                        pathname: isNew
                          ? "/(seller)/order-detail"
                          : "/(seller)/delivery-flow",
                        params: { id: order._id },
                      })
                    }
                    className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-3 flex-1">
                        {order.buyer.avatar ? (
                          <Avatar
                            uri={order.buyer.avatar}
                            name={order.buyer.name}
                            size={40}
                            rounded={12}
                          />
                        ) : (
                          <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
                            <Ionicons name="person" size={18} color={AQUA} />
                          </View>
                        )}
                        <View className="flex-1">
                          <Text className="text-sm font-semibold text-gray-800">
                            {order.buyer.name ?? "Customer"} · {totalJars} jar
                            {totalJars > 1 ? "s" : ""}
                          </Text>
                          <Text className="text-xs text-gray-400" numberOfLines={1}>
                            {fmtDate(order.createdAt)} · ₹{order.total}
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
                          {isNew ? "New" : statusLabel(order.status)}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-2">
                      <Ionicons name="location-outline" size={13} color="#9ca3af" />
                      <Text className="text-xs text-gray-500 flex-1" numberOfLines={1}>
                        {order.address}
                      </Text>
                      <DeliveryBadge order={order} size="sm" />
                    </View>

                    {isNew ? (
                      <View className="flex-row gap-2 pt-1 border-t border-gray-100">
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => quickDecline(order._id)}
                          className="flex-1 bg-gray-50 rounded-xl py-2.5 items-center"
                        >
                          <Text className="text-xs font-semibold text-red-500">
                            Decline
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => quickAccept(order._id)}
                          className={`flex-1 rounded-xl py-2.5 items-center ${
                            isActing ? "bg-aqua-400" : "bg-aqua-500"
                          }`}
                        >
                          <Text className="text-xs font-semibold text-white">
                            {isActing ? "…" : "Accept"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View className="flex-row items-center justify-end pt-1 border-t border-gray-100">
                        <Text className="text-xs font-semibold text-aqua-600">
                          Open delivery ›
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* ── Week earnings CTA (aqua gradient, same radius language) ── */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push("/(seller)/earnings")}
          className="mx-5 mb-6"
        >
          <LinearGradient
            colors={GRADIENT_AQUA}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 24,
              padding: 20,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View className="flex-1">
              <Text className="text-sm text-aqua-100 font-medium">This week</Text>
              <Text className="text-3xl font-bold text-white mt-0.5">
                ₹{week?.earnings ?? 0}
              </Text>
              <Text className="text-xs text-aqua-100 mt-1">
                {week?.deliveries ?? 0} deliveries · View earnings ›
              </Text>
            </View>
            <View className="w-14 h-14 rounded-full bg-white/20 items-center justify-center">
              <Ionicons name="wallet-outline" size={26} color="#fff" />
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* ── Trust badges (same grid as buyer) ──────────────────────── */}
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
                <Text className="text-xs font-bold text-gray-800">{b.title}</Text>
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
