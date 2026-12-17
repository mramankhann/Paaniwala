import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useApi } from "../../lib/useApi";
import {
  listMyOrders,
  Order,
  updateOrderStatus,
  statusLabel,
  isActive,
} from "../../api/orders";

type Tab = "new" | "active" | "completed";

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function WatermanOrders() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("new");
  const [actingOn, setActingOn] = useState<string | null>(null);

  const fetcher = useCallback(() => listMyOrders(), []);
  const { data, loading, error, refetch } = useApi<Order[]>(fetcher, {
    intervalMs: 5000,
  });

  const all = data ?? [];
  const newOrders = all.filter((o) => o.status === "pending");
  const activeOrders = all.filter(
    (o) => o.status === "accepted" || o.status === "out_for_delivery"
  );
  const pastOrders = all.filter((o) => !isActive(o.status));

  const list =
    tab === "new" ? newOrders : tab === "active" ? activeOrders : pastOrders;

  async function accept(id: string) {
    try {
      setActingOn(id);
      await updateOrderStatus(id, "accepted");
      await refetch();
    } catch (e: any) {
      Alert.alert("Couldn't accept", e?.response?.data?.error ?? "Try again");
    } finally {
      setActingOn(null);
    }
  }

  async function decline(id: string) {
    Alert.alert("Decline order?", "The customer will be notified.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: async () => {
          try {
            setActingOn(id);
            await updateOrderStatus(id, "declined");
            await refetch();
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

  return (
    <Screen>
      <View className="px-5 pt-4 pb-2">
        <Text className="text-2xl font-bold text-gray-900">Orders</Text>
        <Text className="text-sm text-gray-400">
          Manage incoming and active deliveries
        </Text>
      </View>

      <View className="px-5 mt-3">
        <View className="flex-row bg-gray-100 rounded-2xl p-1">
          {(["new", "active", "completed"] as Tab[]).map((t) => {
            const count =
              t === "new"
                ? newOrders.length
                : t === "active"
                ? activeOrders.length
                : pastOrders.length;
            const label =
              t === "new" ? "New" : t === "active" ? "Active" : "Past";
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
                    tab === t ? "text-emerald-600" : "text-gray-500"
                  }`}
                >
                  {label}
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
            <ActivityIndicator color="#10b981" />
          </View>
        ) : error ? (
          <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
            <Text className="text-sm text-red-500">Failed to load orders</Text>
            <TouchableOpacity onPress={refetch} className="mt-3">
              <Text className="text-emerald-600 text-sm font-semibold">
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : list.length === 0 ? (
          <View className="bg-gray-50 rounded-2xl p-10 items-center mt-6">
            <Text className="text-4xl mb-2">📭</Text>
            <Text className="text-sm text-gray-500 font-medium">
              {tab === "new"
                ? "No new orders right now"
                : tab === "active"
                ? "No active deliveries"
                : "No completed orders"}
            </Text>
          </View>
        ) : (
          <View className="gap-3 pb-8">
            {list.map((o) => {
              const itemSummary = o.items
                .map((i) => `${i.quantity}× ${i.jarSize}L`)
                .join(" · ");
              const isActing = actingOn === o._id;
              return (
                <TouchableOpacity
                  key={o._id}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push({
                      pathname:
                        o.status === "pending"
                          ? "/(waterman)/order-detail"
                          : "/(waterman)/delivery-flow",
                      params: { id: o._id },
                    })
                  }
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <View className="w-9 h-9 bg-emerald-100 rounded-xl items-center justify-center">
                        <Ionicons name="person" size={16} color="#10b981" />
                      </View>
                      <View>
                        <Text className="text-sm font-semibold text-gray-900">
                          {o.student.name ?? "Customer"}
                        </Text>
                        <Text className="text-xs text-gray-400">
                          #{o._id.slice(-5).toUpperCase()} ·{" "}
                          {statusLabel(o.status)}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-sm font-bold text-emerald-600">
                      ₹{o.total}
                    </Text>
                  </View>

                  <View className="flex-row items-start gap-2">
                    <Ionicons
                      name="location-outline"
                      size={13}
                      color="#9ca3af"
                      style={{ marginTop: 2 }}
                    />
                    <Text className="text-xs text-gray-500 flex-1">
                      {o.address}
                    </Text>
                  </View>

                  <View className="flex-row items-center justify-between pt-2 border-t border-gray-100">
                    <Text className="text-xs text-gray-600">{itemSummary}</Text>
                    {tab === "new" && (
                      <View className="flex-row gap-2">
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => decline(o._id)}
                          className="bg-red-50 rounded-xl px-3 py-1.5"
                        >
                          <Text className="text-xs font-semibold text-red-500">
                            Decline
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={isActing}
                          onPress={() => accept(o._id)}
                          className={`rounded-xl px-3 py-1.5 ${
                            isActing ? "bg-emerald-300" : "bg-emerald-500"
                          }`}
                        >
                          <Text className="text-xs font-semibold text-white">
                            {isActing ? "..." : "Accept"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    {tab === "active" && (
                      <TouchableOpacity
                        onPress={() =>
                          router.push({
                            pathname: "/(waterman)/delivery-flow",
                            params: { id: o._id },
                          })
                        }
                        className="bg-emerald-500 rounded-xl px-3 py-1.5"
                      >
                        <Text className="text-xs font-semibold text-white">
                          Open
                        </Text>
                      </TouchableOpacity>
                    )}
                    {tab === "completed" && (
                      <Text className="text-xs text-gray-400">
                        {fmtDate(o.updatedAt)}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
