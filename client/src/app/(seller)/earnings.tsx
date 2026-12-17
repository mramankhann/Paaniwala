import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useApi } from "../../lib/useApi";
import { useOrderEvents } from "../../lib/socket";
import { getMyStats, SellerStats } from "../../api/sellers";
import { listMyOrders, Order } from "../../api/orders";

type Range = "today" | "week" | "month";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
  });
}

export default function SellerEarnings() {
  const router = useRouter();
  const [range, setRange] = useState<Range>("today");

  const statsFetcher = useCallback(() => getMyStats(), []);
  const ordersFetcher = useCallback(() => listMyOrders(), []);

  // Real-time: socket order events drive updates; polling is a 30s safety net.
  const {
    data: stats,
    loading: statsLoading,
    refetch: refetchStats,
  } = useApi<SellerStats>(statsFetcher, { intervalMs: 30000 });

  const {
    data: orders,
    refetch: refetchOrders,
  } = useApi<Order[]>(ordersFetcher, { intervalMs: 30000 });

  useOrderEvents(
    useCallback(() => {
      refetchStats();
      refetchOrders();
    }, [refetchStats, refetchOrders])
  );

  useFocusEffect(
    useCallback(() => {
      refetchStats();
      refetchOrders();
    }, [refetchStats, refetchOrders])
  );

  const s = stats?.[range] ?? { deliveries: 0, earnings: 0 };

  // Recent delivered orders for the payout history-style list
  const deliveredOrders = (orders ?? [])
    .filter((o) => o.status === "delivered")
    .slice(0, 20);

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        refreshControl={
          <RefreshControl
            refreshing={statsLoading && !stats}
            onRefresh={() => {
              refetchStats();
              refetchOrders();
            }}
          />
        }
      >
        <View className="px-5 pt-4 pb-2">
          <Text className="text-2xl font-bold text-gray-900">Earnings</Text>
          <Text className="text-sm text-gray-400">
            Your water sales and history
          </Text>
        </View>

        <View className="px-5 mt-3">
          <View className="flex-row bg-gray-100 rounded-2xl p-1">
            {(["today", "week", "month"] as Range[]).map((r) => (
              <TouchableOpacity
                key={r}
                onPress={() => setRange(r)}
                className={`flex-1 py-2 rounded-xl items-center ${
                  range === r ? "bg-white" : ""
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    range === r ? "text-aqua-600" : "text-gray-500"
                  }`}
                >
                  {r === "today" ? "Today" : r === "week" ? "This Week" : "This Month"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View className="mx-5 mt-4 bg-aqua-500 rounded-3xl p-6">
          <Text className="text-aqua-100 text-sm font-medium">
            Total Earnings
          </Text>
          {statsLoading && !stats ? (
            <ActivityIndicator color="#fff" style={{ marginTop: 8 }} />
          ) : (
            <Text className="text-white text-4xl font-bold mt-2">
              ₹{s.earnings}
            </Text>
          )}
          <View className="flex-row gap-2 mt-4">
            <View className="bg-white/15 rounded-xl px-3 py-1.5 flex-row items-center gap-1">
              <Ionicons name="bicycle" size={12} color="#a7f3d0" />
              <Text className="text-aqua-100 text-xs">
                {s.deliveries} deliveries
              </Text>
            </View>
          </View>
        </View>

        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Breakdown
          </Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-3">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Ionicons name="water-outline" size={14} color="#06b6d4" />
                <Text className="text-sm text-gray-700">Water sales</Text>
              </View>
              <Text className="text-sm font-semibold text-gray-900">
                ₹{s.earnings}
              </Text>
            </View>
            <View className="h-px bg-gray-200" />
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-gray-900">Total</Text>
              <Text className="text-base font-bold text-aqua-600">
                ₹{s.earnings}
              </Text>
            </View>
          </View>
        </View>

        <View className="px-5 mt-5">
          <TouchableOpacity
            onPress={() => router.push("/(seller)/statements")}
            className="bg-white border border-aqua-500 rounded-2xl p-4 flex-row items-center justify-between"
          >
            <View className="flex-row items-center gap-3">
              <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
                <Ionicons name="receipt-outline" size={18} color="#06b6d4" />
              </View>
              <View>
                <Text className="text-sm font-semibold text-gray-900">
                  Payout history
                </Text>
                <Text className="text-xs text-gray-500">
                  Monthly settlement statements
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
          </TouchableOpacity>
        </View>

        <View className="px-5 mt-6 mb-8">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Recent Deliveries
          </Text>
          {deliveredOrders.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center">
              <Text className="text-3xl mb-2">📭</Text>
              <Text className="text-sm text-gray-500 font-medium">
                No deliveries yet
              </Text>
              <Text className="text-xs text-gray-400 mt-1">
                Completed deliveries will appear here.
              </Text>
            </View>
          ) : (
            <View className="bg-gray-50 rounded-2xl overflow-hidden">
              {deliveredOrders.map((o, i) => (
                <TouchableOpacity
                  key={o._id}
                  onPress={() =>
                    router.push({
                      pathname: "/(seller)/order-detail",
                      params: { id: o._id },
                    })
                  }
                  className={`flex-row items-center gap-3 p-4 ${
                    i !== deliveredOrders.length - 1
                      ? "border-b border-gray-200"
                      : ""
                  }`}
                >
                  <View className="w-10 h-10 bg-white rounded-full items-center justify-center">
                    <Ionicons name="arrow-down" size={16} color="#16a34a" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-gray-900">
                      +₹{o.subtotal}
                    </Text>
                    <Text className="text-xs text-gray-400">
                      #{o._id.slice(-5).toUpperCase()} · {fmtDate(o.updatedAt)}
                    </Text>
                  </View>
                  <View
                    className="rounded-full px-3 py-1"
                    style={{ backgroundColor: "#dcfce7" }}
                  >
                    <Text
                      className="text-xs font-semibold"
                      style={{ color: "#16a34a" }}
                    >
                      Delivered
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
