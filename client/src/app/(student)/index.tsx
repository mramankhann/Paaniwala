import { useCallback } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useAuth } from "../../lib/auth-context";
import { useApi } from "../../lib/useApi";
import { listMyOrders, Order, statusLabel, isActive } from "../../api/orders";

const QUICK_ACTIONS = [
  { icon: "add-circle-outline" as const, label: "Order Water", color: "#3b82f6", bg: "#eff6ff", route: "/(student)/nearby" },
  { icon: "list-outline" as const,       label: "My Orders",  color: "#8b5cf6", bg: "#f5f3ff", route: "/(student)/orders" },
  { icon: "location-outline" as const,   label: "Nearby",     color: "#f59e0b", bg: "#fffbeb", route: "/(student)/nearby" },
  { icon: "person-outline" as const,     label: "Profile",    color: "#10b981", bg: "#ecfdf5", route: "/(student)/profile" },
];

function statusStyle(status: string) {
  if (status === "delivered") return { text: "#16a34a", bg: "#dcfce7" };
  if (status === "cancelled" || status === "declined") return { text: "#dc2626", bg: "#fee2e2" };
  if (status === "out_for_delivery") return { text: "#d97706", bg: "#fef3c7" };
  if (status === "accepted") return { text: "#2563eb", bg: "#dbeafe" };
  return { text: "#6b7280", bg: "#f3f4f6" };
}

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

export default function StudentHome() {
  const { user, avatarUri, signOut, refreshUser } = useAuth();
  const router = useRouter();

  const fetcher = useCallback(() => listMyOrders(), []);
  const { data: orders, loading, refetch } = useApi<Order[]>(fetcher, {
    intervalMs: 8000,
  });

  useFocusEffect(
    useCallback(() => {
      refreshUser();
      refetch();
    }, [refreshUser, refetch])
  );

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/welcome");
  }

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  const recent = (orders ?? []).slice(0, 3);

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
        <View className="px-5 pt-4 pb-3 flex-row items-center justify-between">
          <View>
            <Text className="text-sm text-gray-400 font-medium">Good morning 👋</Text>
            <Text className="text-xl font-bold text-gray-900">
              {user?.name ?? "Student"}
            </Text>
          </View>
          <TouchableOpacity onPress={() => router.push("/(student)/profile")}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={{ width: 44, height: 44, borderRadius: 999 }}
              />
            ) : (
              <View className="w-11 h-11 rounded-full bg-blue-500 items-center justify-center">
                <Text className="text-white font-bold text-base">{initials}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View className="mx-5 mt-2 mb-5 rounded-3xl bg-blue-500 p-5">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-blue-100 text-sm font-medium">
              Quick Order
            </Text>
            <Ionicons name="water-outline" size={20} color="#bfdbfe" />
          </View>
          <Text className="text-white text-2xl font-bold mb-1">
            Need a jar?
          </Text>
          <Text className="text-blue-200 text-sm mb-5">
            Browse nearby watermen and order in seconds.
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(student)/nearby")}
            className="bg-white/20 rounded-2xl py-3 items-center"
          >
            <Text className="text-white font-semibold text-sm">
              Find Watermen
            </Text>
          </TouchableOpacity>
        </View>

        <View className="px-5 mb-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Quick Actions</Text>
          <View className="flex-row flex-wrap gap-3">
            {QUICK_ACTIONS.map((action) => (
              <TouchableOpacity
                key={action.label}
                activeOpacity={0.75}
                onPress={() => router.push(action.route as any)}
                style={{ width: "47%", backgroundColor: action.bg }}
                className="rounded-2xl p-4 items-center gap-2"
              >
                <View
                  className="w-11 h-11 rounded-full items-center justify-center"
                  style={{ backgroundColor: action.color + "20" }}
                >
                  <Ionicons name={action.icon} size={22} color={action.color} />
                </View>
                <Text className="text-sm font-semibold text-gray-700">{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View className="mx-5 mb-6 bg-sky-50 rounded-3xl p-5 flex-row items-center justify-between">
          <View className="flex-1">
            <Text className="text-base font-bold text-gray-900 mb-1">Need water now?</Text>
            <Text className="text-sm text-gray-500 mb-3">
              Get a 20L jar delivered in under 30 min.
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(student)/nearby")}
              className="bg-blue-500 rounded-xl py-2 px-4 self-start"
            >
              <Text className="text-white font-semibold text-sm">Order Now</Text>
            </TouchableOpacity>
          </View>
          <Text className="text-5xl ml-3">💧</Text>
        </View>

        <View className="px-5 mb-8">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">Recent Orders</Text>
            <TouchableOpacity onPress={() => router.push("/(student)/orders")}>
              <Text className="text-sm font-medium text-blue-500">See all</Text>
            </TouchableOpacity>
          </View>

          {recent.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center">
              <Text className="text-3xl mb-2">📦</Text>
              <Text className="text-sm text-gray-500 font-medium">No orders yet</Text>
              <Text className="text-xs text-gray-400 mt-1">
                Tap "Order Now" to place your first order.
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {recent.map((order) => {
                const s = statusStyle(order.status);
                const totalJars = order.items.reduce((sum, i) => sum + i.quantity, 0);
                return (
                  <TouchableOpacity
                    key={order._id}
                    activeOpacity={0.8}
                    onPress={() =>
                      router.push({
                        pathname: "/(student)/order-detail",
                        params: { id: order._id },
                      })
                    }
                    className="bg-gray-50 rounded-2xl p-4 flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center gap-3">
                      <View className="w-10 h-10 bg-blue-100 rounded-xl items-center justify-center">
                        <Ionicons name="water" size={18} color="#3b82f6" />
                      </View>
                      <View>
                        <Text className="text-sm font-semibold text-gray-800">
                          {totalJars} Jar{totalJars > 1 ? "s" : ""} · ₹{order.total}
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
                      <Text className="text-xs font-semibold" style={{ color: s.text }}>
                        {statusLabel(order.status)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        <View className="px-5 mb-10">
          <TouchableOpacity
            onPress={handleSignOut}
            className="border border-red-200 rounded-2xl py-3 items-center"
          >
            <Text className="text-red-500 font-semibold text-sm">Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </Screen>
  );
}
