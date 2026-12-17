import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Keyboard,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  listMyOrders,
  Order,
  OrderStatus,
  jarCount,
} from "../../api/orders";
import { useOrderEvents } from "../../lib/socket";
import { AQUA, GRAY_ICON } from "../../lib/theme";

const LEFT: TabItem[] = [
  { name: "index", label: "Home", icon: "home-outline", iconActive: "home" },
  { name: "orders", label: "Orders", icon: "bicycle-outline", iconActive: "bicycle" },
];
const RIGHT: TabItem[] = [
  { name: "earnings", label: "Earnings", icon: "cash-outline", iconActive: "cash" },
  { name: "profile", label: "Profile", icon: "person-outline", iconActive: "person" },
];

interface TabItem {
  name: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconActive: React.ComponentProps<typeof Ionicons>["name"];
}

const FLOW: OrderStatus[] = ["accepted", "out_for_delivery", "delivered"];

function progressFor(status: OrderStatus): {
  step: number;
  total: number;
  short: string;
} {
  const total = FLOW.length;
  if (status === "accepted") {
    return { step: 1, total, short: "Accepted" };
  }
  if (status === "out_for_delivery") {
    return { step: 2, total, short: "On the way" };
  }
  return { step: 0, total, short: "Deliveries" };
}

function pickActive(orders: Order[]): Order | null {
  const live = orders.filter(
    (o) => o.status === "accepted" || o.status === "out_for_delivery"
  );
  if (live.length === 0) return null;
  live.sort((a, b) => {
    const rank = (s: OrderStatus) => (s === "out_for_delivery" ? 2 : 1);
    const dr = rank(b.status) - rank(a.status);
    if (dr !== 0) return dr;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  return live[0];
}

const FAB_SIZE = 56;

function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <View className="flex-row items-center gap-1">
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const filled = n <= step;
        const current = n === step;
        return (
          <View
            key={n}
            style={{
              width: current ? 14 : 7,
              height: 5,
              borderRadius: 3,
              backgroundColor: filled ? "#fff" : "rgba(255,255,255,0.35)",
            }}
          />
        );
      })}
    </View>
  );
}

/** Compact strip above the tabs — shows the live delivery at a glance. */
function ActiveOrderStrip({
  order,
  onPress,
}: {
  order: Order;
  onPress: () => void;
}) {
  const progress = progressFor(order.status);
  const name = order.buyer?.name ?? "Customer";
  const jars = jarCount(order);
  const code = `#${order._id.slice(-5).toUpperCase()}`;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      className="mx-3 mb-1 rounded-2xl px-3.5 py-2.5 flex-row items-center gap-3"
      style={{ backgroundColor: AQUA }}
    >
      <View className="w-9 h-9 rounded-full bg-white/20 items-center justify-center">
        <Text className="text-white text-xs font-bold">
          {progress.step}/{progress.total}
        </Text>
      </View>
      <View className="flex-1">
        <View className="flex-row items-center justify-between">
          <Text className="text-white text-sm font-bold" numberOfLines={1}>
            {name} · {code}
          </Text>
          <Text className="text-aqua-100 text-[11px] font-semibold ml-2">
            ₹{order.total}
          </Text>
        </View>
        <View className="flex-row items-center justify-between mt-1">
          <Text className="text-aqua-100 text-[11px]" numberOfLines={1}>
            {progress.short} · {jars} jar{jars > 1 ? "s" : ""}
          </Text>
          <StepDots step={progress.step} total={progress.total} />
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </TouchableOpacity>
  );
}

export function SellerTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [keyboardUp, setKeyboardUp] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);

  const refresh = useCallback(async () => {
    try {
      const list = await listMyOrders();
      setOrders(list ?? []);
    } catch {
      // keep last known state
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 30000);
    return () => clearInterval(id);
  }, [refresh]);

  useOrderEvents(refresh);

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvt, () => setKeyboardUp(true));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const active = useMemo(() => pickActive(orders), [orders]);
  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === "pending").length,
    [orders]
  );
  const liveCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status === "accepted" || o.status === "out_for_delivery"
      ).length,
    [orders]
  );
  const progress = active ? progressFor(active.status) : null;

  const focusedName = state.routes[state.index]?.name;
  if (keyboardUp) return null;

  function goTo(name: string, params?: Record<string, string>) {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = navigation.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (!event.defaultPrevented) {
      navigation.navigate(name as never, params as never);
    }
  }

  /** Center FAB / strip — open the live delivery, or Active list if none. */
  function openActiveDelivery() {
    if (!active) {
      goTo("orders", { tab: "active" });
      return;
    }
    router.push({
      pathname: "/(seller)/delivery-flow",
      params: { id: active._id },
    });
  }

  const renderTab = (item: TabItem) => {
    const activeTab = focusedName === item.name;
    // Orders tab: pending badge, or live count when no pending.
    const badge =
      item.name === "orders"
        ? pendingCount > 0
          ? pendingCount
          : liveCount > 0
          ? liveCount
          : 0
        : 0;
    const badgeColor = pendingCount > 0 ? "#ef4444" : "#f59e0b";

    return (
      <TouchableOpacity
        key={item.name}
        onPress={() => {
          // Orders tab always opens the New segment.
          if (item.name === "orders") {
            goTo("orders", { tab: "new" });
            return;
          }
          goTo(item.name);
        }}
        className="flex-1 items-center justify-center gap-0.5 pt-2"
        activeOpacity={0.7}
      >
        <View>
          <Ionicons
            name={activeTab ? item.iconActive : item.icon}
            size={22}
            color={activeTab ? AQUA : GRAY_ICON}
          />
          {badge > 0 && (
            <View
              className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full items-center justify-center"
              style={{ backgroundColor: badgeColor }}
            >
              <Text className="text-[9px] font-bold text-white">{badge}</Text>
            </View>
          )}
        </View>
        <Text
          className="text-[11px] font-semibold"
          style={{ color: activeTab ? AQUA : GRAY_ICON }}
          numberOfLines={1}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View
      className="bg-white border-t border-gray-100"
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 12,
      }}
    >
      {active ? (
        <View className="pt-2">
          <ActiveOrderStrip order={active} onPress={openActiveDelivery} />
        </View>
      ) : null}

      <View className="flex-row">
        {LEFT.map(renderTab)}

        <View className="flex-1 items-center justify-end pb-1">
          <TouchableOpacity
            onPress={() => goTo("orders", { tab: "active" })}
            activeOpacity={0.85}
            className="items-center"
            style={{ marginTop: active ? -18 : -28 }}
          >
            <View className="relative">
              <View
                className="items-center justify-center border-4 border-white"
                style={{
                  width: FAB_SIZE,
                  height: FAB_SIZE,
                  borderRadius: FAB_SIZE / 2,
                  backgroundColor: AQUA,
                  shadowColor: AQUA,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.4,
                  shadowRadius: 8,
                  elevation: 8,
                }}
              >
                {progress ? (
                  <Text className="text-white text-[15px] font-bold leading-5">
                    {progress.step}/{progress.total}
                  </Text>
                ) : (
                  <Ionicons name="bicycle" size={26} color="#fff" />
                )}
              </View>
              {liveCount > 1 && (
                <View className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-amber-500 rounded-full items-center justify-center border-2 border-white">
                  <Text className="text-[9px] font-bold text-white">
                    {liveCount}
                  </Text>
                </View>
              )}
            </View>
            <Text
              className="text-[11px] font-semibold mt-0.5"
              style={{ color: AQUA }}
              numberOfLines={1}
            >
              Deliveries
            </Text>
          </TouchableOpacity>
        </View>

        {RIGHT.map(renderTab)}
      </View>
    </View>
  );
}
