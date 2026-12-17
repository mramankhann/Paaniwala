import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { DeliveryBadge } from "../../components/ui/DeliveryBadge";
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { useOrderEvents, useUnreadRefresh } from "../../lib/socket";
import {
  listMyOrders,
  Order,
  updateOrderStatus,
  statusLabel,
  statusColor,
  isActive,
} from "../../api/orders";
import { getUnreadCounts, UnreadCounts } from "../../api/messages";
import { AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

const EMPTY_BOX = require("../../../assets/empty-box.png");

type Tab = "new" | "active" | "completed";

function parseTab(value?: string | string[]): Tab | null {
  const v = Array.isArray(value) ? value[0] : value;
  if (v === "new" || v === "active" || v === "completed") return v;
  return null;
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

export default function SellerOrders() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(() => parseTab(params.tab) ?? "new");
  const [actingOn, setActingOn] = useState<string | null>(null);

  // Bottom tabs pass ?tab=new | active so Orders / Deliveries land on the right segment.
  useEffect(() => {
    const next = parseTab(params.tab);
    if (next) setTab(next);
  }, [params.tab]);

  const fetcher = useCallback(() => listMyOrders(), []);
  const { data, loading, error, refetch } = useApi<Order[]>(fetcher, {
    intervalMs: 30000,
  });
  useOrderEvents(refetch);

  const unreadFetcher = useCallback(() => getUnreadCounts(), []);
  const { data: unread, refetch: refetchUnread } = useApi<UnreadCounts>(
    unreadFetcher,
    { intervalMs: 30000 }
  );
  useUnreadRefresh(refetchUnread);
  useFocusEffect(
    useCallback(() => {
      refetchUnread();
    }, [refetchUnread])
  );
  const counts = unread?.counts ?? {};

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
      toastError({
        title: "Couldn't accept",
        message: e?.response?.data?.error ?? "Try again",
      });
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

  return (
    <Screen>
      <View className="px-5 pt-4 pb-2">
        <Text className="text-2xl font-bold text-gray-900">Orders</Text>
        <Text className="text-sm text-gray-400">
          Track and manage your deliveries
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
                    tab === t ? "text-aqua-600" : "text-gray-500"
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
            <ActivityIndicator color={AQUA} />
          </View>
        ) : error ? (
          <View className="bg-red-50 rounded-2xl p-6 items-center mt-6">
            <Text className="text-sm text-red-500">Failed to load orders</Text>
            <TouchableOpacity onPress={refetch} className="mt-3">
              <Text className="text-aqua-600 text-sm font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : list.length === 0 ? (
          <View className="bg-gray-50 rounded-2xl p-10 items-center mt-6">
            <Image
              source={EMPTY_BOX}
              style={{ width: 72, height: 72, marginBottom: 8 }}
              resizeMode="contain"
            />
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
              const s = statusColor(o.status);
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
                          ? "/(seller)/order-detail"
                          : "/(seller)/delivery-flow",
                      params: { id: o._id },
                    })
                  }
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      {o.buyer.avatar ? (
                        <Avatar
                          uri={o.buyer.avatar}
                          name={o.buyer.name}
                          size={36}
                          rounded={12}
                        />
                      ) : (
                        <View className="w-9 h-9 bg-aqua-100 rounded-xl items-center justify-center">
                          <Ionicons name="person" size={16} color={AQUA} />
                        </View>
                      )}
                      <View>
                        <Text className="text-sm font-semibold text-gray-900">
                          #{o._id.slice(-5).toUpperCase()}
                        </Text>
                        <Text className="text-xs text-gray-400">
                          {o.buyer.name ?? "Customer"}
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

                  <View className="flex-row items-center gap-2">
                    <Ionicons name="location-outline" size={13} color="#9ca3af" />
                    <Text className="text-xs text-gray-500 flex-1" numberOfLines={1}>
                      {o.address}
                    </Text>
                    <DeliveryBadge order={o} size="sm" />
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs text-gray-400">
                      {fmtDate(o.createdAt)}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      {isActive(o.status) && (
                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: "/(seller)/chat",
                              params: { id: o._id },
                            })
                          }
                          className="flex-row items-center gap-1.5 bg-gray-100 rounded-xl px-3 py-1.5"
                        >
                          <Ionicons
                            name="chatbubble-ellipses-outline"
                            size={14}
                            color={AQUA}
                          />
                          <Text className="text-xs font-semibold text-aqua-600">
                            Chat
                          </Text>
                          {(counts[o._id] ?? 0) > 0 && (
                            <View className="min-w-[16px] h-4 px-1 bg-red-500 rounded-full items-center justify-center">
                              <Text className="text-[10px] font-bold text-white">
                                {counts[o._id]}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      )}
                      {tab === "new" && (
                        <>
                          <TouchableOpacity
                            disabled={isActing}
                            onPress={() => decline(o._id)}
                            className="bg-gray-100 rounded-xl px-3 py-1.5"
                          >
                            <Text className="text-xs font-semibold text-red-500">
                              Decline
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            disabled={isActing}
                            onPress={() => accept(o._id)}
                            className={`rounded-xl px-3 py-1.5 ${
                              isActing ? "bg-aqua-400" : "bg-aqua-500"
                            }`}
                          >
                            <Text className="text-xs font-semibold text-white">
                              {isActing ? "…" : "Accept"}
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}
                      {tab === "active" && (
                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: "/(seller)/delivery-flow",
                              params: { id: o._id },
                            })
                          }
                          className="flex-row items-center gap-1.5 bg-aqua-50 rounded-xl px-3 py-1.5"
                        >
                          <Ionicons name="navigate" size={14} color={AQUA} />
                          <Text className="text-xs font-semibold text-aqua-600">
                            Open
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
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
