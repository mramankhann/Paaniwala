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
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { useOrderEvents, useUnreadRefresh } from "../../lib/socket";
import { useReorder } from "../../lib/reorder";
import {
  listMyOrders,
  getJarBalances,
  JarBalances,
  Order,
  isActive,
  statusLabel,
  statusColor,
} from "../../api/orders";
import { getUnreadCounts, UnreadCounts } from "../../api/messages";
import { AQUA } from "../../lib/theme";

type Tab = "active" | "past";

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function BuyerOrders() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("active");

  const fetcher = useCallback(() => listMyOrders(), []);
  // Real-time: live socket events drive updates; polling is a 30s safety net.
  const { data, loading, error, refetch } = useApi<Order[]>(fetcher, {
    intervalMs: 30000,
  });

  // Outstanding empty jars owed to sellers (aggregated over delivered orders).
  const jarFetcher = useCallback(() => getJarBalances(), []);
  const { data: jarData, refetch: refetchJars } = useApi<JarBalances>(
    jarFetcher,
    { intervalMs: 30000 }
  );

  // A delivery/return changes both the order and the jar balance, so refresh
  // both on any live order event.
  const refetchAll = useCallback(() => {
    refetch();
    refetchJars();
  }, [refetch, refetchJars]);
  useOrderEvents(refetchAll);

  const { promptReorder, busyId } = useReorder();

  // Unread chat counts per order; refreshed on any incoming message and when
  // the screen regains focus (so opening a thread clears its badge here).
  const unreadFetcher = useCallback(() => getUnreadCounts(), []);
  const { data: unread, refetch: refetchUnread } = useApi<UnreadCounts>(
    unreadFetcher,
    { intervalMs: 30000 }
  );
  useUnreadRefresh(refetchUnread);
  useFocusEffect(
    useCallback(() => {
      refetchUnread();
      refetchJars();
    }, [refetchUnread, refetchJars])
  );
  const counts = unread?.counts ?? {};
  const jarBalances = jarData?.balances ?? [];
  const jarsTotal = jarData?.total ?? 0;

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
                    tab === t ? "text-aqua-600" : "text-gray-500"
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
        {jarBalances.length > 0 && (
          <View className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 mb-4 flex-row items-center gap-3">
            <View className="w-9 h-9 bg-amber-100 rounded-xl items-center justify-center">
              <Ionicons name="water" size={18} color="#d97706" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-amber-800">
                {jarsTotal} empty jar{jarsTotal > 1 ? "s" : ""} to return
              </Text>
              <Text className="text-xs text-amber-700 mt-0.5">
                {jarBalances
                  .map(
                    (b) =>
                      `${b.user.businessName || b.user.name || "Seller"} (${
                        b.outstanding
                      })`
                  )
                  .join(" · ")}
              </Text>
            </View>
          </View>
        )}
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
              const s = statusColor(o.status);
              const itemSummary = o.items
                .map((i) => `${i.quantity}× ${i.jarSize}L`)
                .join(" · ");
              return (
                <TouchableOpacity
                  key={o._id}
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push({
                      pathname: "/(buyer)/order-detail",
                      params: { id: o._id },
                    })
                  }
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      {o.seller.avatar ? (
                        <Avatar
                          uri={o.seller.avatar}
                          name={o.seller.businessName || o.seller.name}
                          size={36}
                          rounded={12}
                        />
                      ) : (
                        <View className="w-9 h-9 bg-aqua-100 rounded-xl items-center justify-center">
                          <Ionicons name="water" size={16} color={AQUA} />
                        </View>
                      )}
                      <View>
                        <Text className="text-sm font-semibold text-gray-900">
                          #{o._id.slice(-5).toUpperCase()}
                        </Text>
                        <Text className="text-xs text-gray-400">
                          {o.seller.businessName ??
                            o.seller.name ??
                            "Seller"}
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

                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs text-gray-400">
                      {fmtDate(o.createdAt)}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      {isActive(o.status) && (
                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: "/(buyer)/chat",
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
                      {tab === "past" && (
                        <TouchableOpacity
                          onPress={() => promptReorder(o)}
                          disabled={busyId === o._id}
                          className="flex-row items-center gap-1.5 bg-aqua-50 rounded-xl px-3 py-1.5"
                        >
                          {busyId === o._id ? (
                            <ActivityIndicator size="small" color={AQUA} />
                          ) : (
                            <>
                              <Ionicons
                                name="repeat"
                                size={14}
                                color={AQUA}
                              />
                              <Text className="text-xs font-semibold text-aqua-600">
                                Reorder
                              </Text>
                            </>
                          )}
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
