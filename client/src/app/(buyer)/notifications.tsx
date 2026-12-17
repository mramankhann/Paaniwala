import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { useOrderEvents } from "../../lib/socket";
import { listMyOrders, Order } from "../../api/orders";
import { AQUA, AQUA_BG } from "../../lib/theme";

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
  return new Date(iso).toLocaleDateString();
}

interface Notif {
  id: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  color: string;
  bg: string;
  title: string;
  body: string;
  at: string;
  orderId: string;
}

// Real activity feed built from the buyer's orders + their status timeline.
function buildNotifs(orders: Order[]): Notif[] {
  const out: Notif[] = [];
  for (const o of orders) {
    const id = o._id.slice(-5).toUpperCase();
    const who = o.seller?.businessName || o.seller?.name || "the seller";
    for (const ev of o.timeline ?? []) {
      let n: Omit<Notif, "id" | "at" | "orderId"> | null = null;
      switch (ev.status) {
        case "pending":
          n = {
            icon: "water",
            color: AQUA,
            bg: AQUA_BG,
            title: "Order placed",
            body: `Order #${id} placed. Waiting for ${who} to accept.`,
          };
          break;
        case "accepted":
          n = {
            icon: "checkmark-circle",
            color: "#10b981",
            bg: "#ecfdf5",
            title: "Order accepted",
            body: `#${id} was accepted by ${who}.`,
          };
          break;
        case "out_for_delivery":
          n = {
            icon: "bicycle",
            color: "#6366f1",
            bg: "#eef2ff",
            title: "Out for delivery",
            body: `#${id} is on the way to you.`,
          };
          break;
        case "delivered":
          n = {
            icon: "checkmark-done-circle",
            color: "#10b981",
            bg: "#ecfdf5",
            title: "Delivered",
            body: `#${id} was delivered. Enjoy your water!`,
          };
          break;
        case "cancelled":
          n = {
            icon: "close-circle",
            color: "#ef4444",
            bg: "#fef2f2",
            title: "Order cancelled",
            body: `#${id} was cancelled.`,
          };
          break;
        case "declined":
          n = {
            icon: "close-circle",
            color: "#ef4444",
            bg: "#fef2f2",
            title: "Order declined",
            body: `${who} declined order #${id}.`,
          };
          break;
      }
      if (n) out.push({ ...n, id: `${o._id}-${ev.status}`, at: ev.at, orderId: o._id });
    }
  }
  return out.sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { data, loading, error, refetch } = useApi<Order[]>(listMyOrders, {
    intervalMs: 30000,
  });
  // Rebuild the feed live when order events arrive; polling is a 30s safety net.
  useOrderEvents(refetch);
  const notifs = buildNotifs(data ?? []);

  return (
    <Screen>
      <ScreenHeader title="Notifications" />

      {loading && !data ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={AQUA} />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center gap-2 px-8">
          <Ionicons name="cloud-offline-outline" size={28} color="#9ca3af" />
          <Text className="text-sm text-gray-500 text-center">
            Couldn&apos;t load notifications. Try again.
          </Text>
        </View>
      ) : notifs.length === 0 ? (
        <View className="flex-1 items-center justify-center gap-2 px-8">
          <View className="w-16 h-16 bg-aqua-50 rounded-3xl items-center justify-center">
            <Ionicons name="notifications-outline" size={26} color={AQUA} />
          </View>
          <Text className="text-base font-bold text-gray-900 mt-1">
            No notifications yet
          </Text>
          <Text className="text-sm text-gray-500 text-center">
            Updates about your orders will show up here.
          </Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
          <View className="gap-1 py-2">
            {notifs.map((n) => (
              <TouchableOpacity
                key={n.id}
                activeOpacity={0.7}
                onPress={() =>
                  router.push({
                    pathname: "/(buyer)/order-detail",
                    params: { id: n.orderId },
                  })
                }
                className="px-5 py-4 flex-row gap-3"
              >
                <View
                  className="w-10 h-10 rounded-full items-center justify-center"
                  style={{ backgroundColor: n.bg }}
                >
                  <Ionicons name={n.icon} size={18} color={n.color} />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-gray-900">
                    {n.title}
                  </Text>
                  <Text className="text-xs text-gray-500 mt-0.5">{n.body}</Text>
                  <Text className="text-xs text-gray-400 mt-1">
                    {timeAgo(n.at)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
