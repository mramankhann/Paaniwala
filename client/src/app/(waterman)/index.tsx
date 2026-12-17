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
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useAuth } from "../../lib/auth-context";
import { useApi } from "../../lib/useApi";
import {
  listIncoming,
  listMyOrders,
  Order,
  updateOrderStatus,
  statusLabel,
} from "../../api/orders";
import { getMyStats, setOnline, WatermanStats } from "../../api/watermen";

export default function WatermanDashboard() {
  const { user, avatarUri, signOut, refreshUser } = useAuth();
  const router = useRouter();
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [actingOn, setActingOn] = useState<string | null>(null);

  const incomingFetcher = useCallback(() => listIncoming(), []);
  const statsFetcher = useCallback(() => getMyStats(), []);
  const ordersFetcher = useCallback(() => listMyOrders(), []);

  const {
    data: incoming,
    refetch: refetchIncoming,
    loading: loadingIncoming,
  } = useApi<Order[]>(incomingFetcher, { intervalMs: 4000 });

  const { data: stats, refetch: refetchStats } = useApi<WatermanStats>(
    statsFetcher,
    { intervalMs: 10000 }
  );

  const { data: allOrders, refetch: refetchAll } = useApi<Order[]>(
    ordersFetcher,
    { intervalMs: 10000 }
  );

  useFocusEffect(
    useCallback(() => {
      refreshUser();
      refetchIncoming();
      refetchStats();
      refetchAll();
    }, [refreshUser, refetchIncoming, refetchStats, refetchAll])
  );

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "W";

  const activeOrders = (allOrders ?? []).filter((o) =>
    ["accepted", "out_for_delivery"].includes(o.status)
  );

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/welcome");
  }

  async function toggleOnline() {
    try {
      setTogglingOnline(true);
      await setOnline(!user?.isOnline);
      await refreshUser();
    } catch (err: any) {
      Alert.alert("Couldn't update", err?.message ?? "Try again");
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
      Alert.alert("Couldn't accept", e?.response?.data?.error ?? "Try again");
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
            Alert.alert(
              "Couldn't decline",
              e?.response?.data?.error ?? "Try again"
            );
          } finally {
            setActingOn(null);
          }
        },
      },
    ]);
  }

  const isOnline = user?.isOnline ?? false;
  const today = stats?.today;
  const week = stats?.week;
  const pending = stats?.pending ?? 0;

  return (
    <Screen>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              refreshUser();
              refetchIncoming();
              refetchStats();
              refetchAll();
            }}
          />
        }
      >
        <View className="px-5 pt-4 pb-3 flex-row items-center justify-between">
          <View>
            <Text className="text-sm text-gray-400 font-medium">Waterman Dashboard</Text>
            <Text className="text-xl font-bold text-gray-900">
              {user?.name ?? "Waterman"}
            </Text>
          </View>
          <TouchableOpacity onPress={() => router.push("/(waterman)/profile")}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={{ width: 44, height: 44, borderRadius: 999 }}
              />
            ) : (
              <View className="w-11 h-11 rounded-full bg-emerald-500 items-center justify-center">
                <Text className="text-white font-bold text-base">{initials}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Online/Offline */}
        <View
          className={`mx-5 mt-2 mb-5 rounded-3xl p-5 flex-row items-center justify-between ${
            isOnline ? "bg-emerald-500" : "bg-gray-600"
          }`}
        >
          <View>
            <Text className="text-white/70 text-sm font-medium mb-1">Status</Text>
            <Text className="text-white text-xl font-bold">
              {isOnline ? "🟢 Online" : "🔴 Offline"}
            </Text>
            <Text className="text-white/80 text-xs mt-1">
              {isOnline
                ? "You're visible to customers"
                : "You won't receive new orders"}
            </Text>
          </View>
          <TouchableOpacity
            disabled={togglingOnline}
            onPress={toggleOnline}
            className="bg-white/20 rounded-2xl px-5 py-3"
          >
            <Text className="text-white font-semibold text-sm">
              {togglingOnline
                ? "..."
                : isOnline
                ? "Go Offline"
                : "Go Online"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View className="px-5 mb-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Today's Overview
          </Text>
          <View className="flex-row flex-wrap gap-3">
            <View
              style={{ width: "47%", backgroundColor: "#ecfdf5" }}
              className="rounded-2xl p-4 gap-2"
            >
              <View
                className="w-9 h-9 rounded-full items-center justify-center"
                style={{ backgroundColor: "#10b98120" }}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#10b981" />
              </View>
              <Text className="text-2xl font-bold text-gray-900">
                {today?.deliveries ?? 0}
              </Text>
              <Text className="text-xs text-gray-500">Today's Deliveries</Text>
            </View>

            <View
              style={{ width: "47%", backgroundColor: "#fffbeb" }}
              className="rounded-2xl p-4 gap-2"
            >
              <View
                className="w-9 h-9 rounded-full items-center justify-center"
                style={{ backgroundColor: "#f59e0b20" }}
              >
                <Ionicons name="time-outline" size={18} color="#f59e0b" />
              </View>
              <Text className="text-2xl font-bold text-gray-900">{pending}</Text>
              <Text className="text-xs text-gray-500">Pending Orders</Text>
            </View>

            <View
              style={{ width: "47%", backgroundColor: "#eff6ff" }}
              className="rounded-2xl p-4 gap-2"
            >
              <View
                className="w-9 h-9 rounded-full items-center justify-center"
                style={{ backgroundColor: "#3b82f620" }}
              >
                <Ionicons name="cash-outline" size={18} color="#3b82f6" />
              </View>
              <Text className="text-2xl font-bold text-gray-900">
                ₹{today?.earnings ?? 0}
              </Text>
              <Text className="text-xs text-gray-500">Today's Earnings</Text>
            </View>

            <View
              style={{ width: "47%", backgroundColor: "#f5f3ff" }}
              className="rounded-2xl p-4 gap-2"
            >
              <View
                className="w-9 h-9 rounded-full items-center justify-center"
                style={{ backgroundColor: "#8b5cf620" }}
              >
                <Ionicons name="star-outline" size={18} color="#8b5cf6" />
              </View>
              <Text className="text-2xl font-bold text-gray-900">
                {(user?.rating ?? 5).toFixed(1)}★
              </Text>
              <Text className="text-xs text-gray-500">Rating</Text>
            </View>
          </View>
        </View>

        {/* Earnings banner */}
        <View className="mx-5 mb-6 bg-violet-50 rounded-3xl p-5 flex-row items-center justify-between">
          <View className="flex-1">
            <Text className="text-base font-bold text-gray-900 mb-1">This Week</Text>
            <Text className="text-3xl font-bold text-violet-600 mb-1">
              ₹{week?.earnings ?? 0}
            </Text>
            <Text className="text-sm text-gray-500 mb-3">
              {week?.deliveries ?? 0} deliveries completed
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(waterman)/earnings")}
              className="bg-violet-500 rounded-xl py-2 px-4 self-start"
            >
              <Text className="text-white font-semibold text-sm">View Earnings</Text>
            </TouchableOpacity>
          </View>
          <Text className="text-5xl ml-3">💰</Text>
        </View>

        {/* Incoming Orders */}
        <View className="px-5 mb-8">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">Incoming Orders</Text>
            <TouchableOpacity onPress={() => router.push("/(waterman)/orders")}>
              <Text className="text-sm font-medium text-emerald-600">See all</Text>
            </TouchableOpacity>
          </View>

          {!incoming && loadingIncoming ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center">
              <Text className="text-sm text-gray-400">Loading...</Text>
            </View>
          ) : (incoming ?? []).length === 0 && activeOrders.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center">
              <Text className="text-3xl mb-2">📭</Text>
              <Text className="text-sm text-gray-500 font-medium">
                No new orders right now
              </Text>
              <Text className="text-xs text-gray-400 mt-1">
                {isOnline ? "Waiting for customers..." : "Go online to receive orders."}
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {(incoming ?? []).map((order) => {
                const totalJars = order.items.reduce(
                  (sum, i) => sum + i.quantity,
                  0
                );
                const isActing = actingOn === order._id;
                return (
                  <TouchableOpacity
                    key={order._id}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push({
                        pathname: "/(waterman)/order-detail",
                        params: { id: order._id },
                      })
                    }
                    className="bg-gray-50 rounded-2xl p-4 gap-3"
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="w-9 h-9 bg-emerald-100 rounded-xl items-center justify-center">
                          <Ionicons name="person" size={16} color="#10b981" />
                        </View>
                        <View>
                          <Text className="text-sm font-semibold text-gray-800">
                            {order.student.name ?? "Customer"}
                          </Text>
                          <Text className="text-xs text-gray-400">
                            +91 {order.student.phone}
                          </Text>
                        </View>
                      </View>
                      <View
                        className="rounded-full px-3 py-1"
                        style={{ backgroundColor: "#eff6ff" }}
                      >
                        <Text
                          className="text-xs font-semibold"
                          style={{ color: "#3b82f6" }}
                        >
                          New
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-start gap-2">
                      <Ionicons
                        name="location-outline"
                        size={14}
                        color="#9ca3af"
                        style={{ marginTop: 1 }}
                      />
                      <Text className="text-xs text-gray-500 flex-1">
                        {order.address}
                      </Text>
                    </View>

                    <View className="flex-row items-center justify-between pt-1 border-t border-gray-100">
                      <Text className="text-sm font-semibold text-gray-700">
                        {totalJars} Jar{totalJars > 1 ? "s" : ""} · ₹{order.total}
                      </Text>
                      <View className="flex-row gap-2">
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => quickDecline(order._id)}
                          className="bg-red-50 rounded-xl px-3 py-2"
                        >
                          <Text className="text-xs font-semibold text-red-500">
                            Decline
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => quickAccept(order._id)}
                          className={`rounded-xl px-3 py-2 ${
                            isActing ? "bg-emerald-300" : "bg-emerald-500"
                          }`}
                        >
                          <Text className="text-xs font-semibold text-white">
                            {isActing ? "..." : "Accept"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}

              {activeOrders.map((order) => {
                const totalJars = order.items.reduce(
                  (sum, i) => sum + i.quantity,
                  0
                );
                return (
                  <TouchableOpacity
                    key={order._id}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push({
                        pathname: "/(waterman)/delivery-flow",
                        params: { id: order._id },
                      })
                    }
                    className="bg-amber-50 border border-amber-100 rounded-2xl p-4 gap-3"
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <View className="w-9 h-9 bg-amber-100 rounded-xl items-center justify-center">
                          <Ionicons name="person" size={16} color="#d97706" />
                        </View>
                        <View>
                          <Text className="text-sm font-semibold text-gray-800">
                            {order.student.name ?? "Customer"}
                          </Text>
                          <Text className="text-xs text-gray-400">
                            {totalJars} Jar{totalJars > 1 ? "s" : ""} · ₹{order.total}
                          </Text>
                        </View>
                      </View>
                      <View
                        className="rounded-full px-3 py-1"
                        style={{ backgroundColor: "#fef3c7" }}
                      >
                        <Text
                          className="text-xs font-semibold"
                          style={{ color: "#d97706" }}
                        >
                          {statusLabel(order.status)}
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row items-center justify-between pt-1 border-t border-amber-200">
                      <Text className="text-xs text-gray-500 flex-1" numberOfLines={1}>
                        {order.address}
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <Text className="text-xs font-semibold text-amber-700">
                          Open delivery
                        </Text>
                        <Ionicons name="chevron-forward" size={14} color="#d97706" />
                      </View>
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
