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
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useApi } from "../../lib/useApi";
import {
  listMyOrders,
  Order,
  isActive,
  statusLabel,
} from "../../api/orders";

type Tab = "active" | "past";

function statusStyle(status: string) {
  if (status === "delivered") return { text: "#16a34a", bg: "#dcfce7" };
  if (status === "cancelled" || status === "declined") return { text: "#dc2626", bg: "#fee2e2" };
  if (status === "out_for_delivery") return { text: "#d97706", bg: "#fef3c7" };
  if (status === "accepted") return { text: "#2563eb", bg: "#dbeafe" };
  return { text: "#6b7280", bg: "#f3f4f6" };
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StudentOrders() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("active");

  const fetcher = useCallback(() => listMyOrders(), []);
  const { data, loading, error, refetch } = useApi<Order[]>(fetcher, {
    intervalMs: 5000,
  });

  const all = data ?? [];
  const active = all.filter((o) => isActive(o.status));
  const past = all.filter((o) => !isActive(o.status));
  const orders = tab === "active" ? active : past;

  return (
    <Screen>
      <View className="px-5 pt-4 pb-2">
        <Text className="text-2xl font-bold text-gray-900">My Orders</Text>
        <Text className="text-sm text-gray-400">Track and review your orders</Text>
      </View>

      <View className="px-5 mt-3">
        <View className="flex-row bg-gray-100 rounded-2xl p-1">
          {(["active", "past"] as Tab[]).map((t) => {
            const count = t === "active" ? active.length : past.length;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setTab(t)}
                className={`flex-1 py-2 rounded-xl items-center ${
                  tab === t ? "bg-white" : ""
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    tab === t ? "text-blue-500" : "text-gray-500"
                  }`}
                >
                  {t === "active" ? "Active" : "Past Orders"}
                  {count > 0 ? ` (${count})` : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        refreshControl={
          <RefreshControl refreshing={loading && !data} onRefresh={refetch} />
        }
      >
        {loading && !data ? (
          <View className="py-12 items-center">
            <ActivityIndicator color="#3b82f6" />
          </View>
        ) : error ? (
          <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
            <Text className="text-sm text-red-500">Failed to load orders</Text>
            <TouchableOpacity onPress={refetch} className="mt-3">
              <Text className="text-blue-500 text-sm font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : orders.length === 0 ? (
          <View className="bg-gray-50 rounded-2xl p-10 items-center mt-6">
            <Text className="text-4xl mb-2">📦</Text>
            <Text className="text-sm text-gray-500 font-medium">
              No {tab === "active" ? "active" : "past"} orders
            </Text>
            <Text className="text-xs text-gray-400 mt-1 text-center">
              {tab === "active"
                ? "Place a new order from the home tab."
                : "Your completed orders will show up here."}
            </Text>
          </View>
        ) : (
          <View className="gap-3 pb-8">
            {orders.map((o) => {
              const s = statusStyle(o.status);
              const itemSummary = o.items
                .map((i) => `${i.quantity}× ${i.jarSize}L`)
                .join(" · ");
              return (
                <TouchableOpacity
                  key={o._id}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push({
                      pathname: "/(student)/order-detail",
                      params: { id: o._id },
                    })
                  }
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <View className="w-9 h-9 bg-blue-100 rounded-xl items-center justify-center">
                        <Ionicons name="water" size={16} color="#3b82f6" />
                      </View>
                      <View>
                        <Text className="text-sm font-semibold text-gray-900">
                          #{o._id.slice(-5).toUpperCase()}
                        </Text>
                        <Text className="text-xs text-gray-400">
                          {o.waterman.businessName ??
                            o.waterman.name ??
                            "Waterman"}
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
                        {statusLabel(o.status)}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center justify-between pt-2 border-t border-gray-100">
                    <Text className="text-xs text-gray-600">{itemSummary}</Text>
                    <Text className="text-sm font-bold text-gray-900">
                      ₹{o.total}
                    </Text>
                  </View>

                  <Text className="text-xs text-gray-400">
                    {fmtDate(o.createdAt)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
