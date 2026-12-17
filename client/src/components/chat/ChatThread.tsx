import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../ui/Screen";
import { ScreenHeader } from "../ui/ScreenHeader";
import { Avatar } from "../ui/Avatar";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth-context";
import { useChatEvents } from "../../lib/socket";
import { useKeyboardHeight } from "../../lib/useKeyboardHeight";
import { getOrder, Order, TERMINAL_STATUSES } from "../../api/orders";
import { listMessages, sendMessage, markRead, ChatMessage } from "../../api/messages";
import { toastError } from "../../lib/toast";

function fmtTime(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Per-order conversation used by both the buyer and seller chat routes. The
// counterparty is derived from the current user's role so one component serves
// both sides. Sending is locked once the order reaches a terminal status.
export function ChatThread({ orderId }: { orderId: string }) {
  const { user } = useAuth();
  const myId = user?._id;

  const orderFetcher = useCallback(() => getOrder(orderId), [orderId]);
  const { data: order } = useApi<Order>(orderFetcher, { enabled: !!orderId });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  // Manual keyboard avoidance (KeyboardAvoidingView is unreliable in Expo Go on
  // Android edge-to-edge). Subtract the Screen's bottom safe-area inset, plus a
  // small gap so the composer doesn't sit flush against the keyboard.
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const pad = kb > 0 ? Math.max(kb - insets.bottom, 0) + 12 : 0;

  const load = useCallback(async () => {
    try {
      const page = await listMessages(orderId);
      setMessages(page.messages);
      setHasMore(page.hasMore);
    } catch {
      // keep whatever is already on screen
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  // Infinite scroll: the inverted list fires onEndReached at the TOP (oldest
  // message), where we page in older history using the oldest loaded id as the
  // cursor and prepend it (de-duped).
  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore) return;
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(orderId, { before: oldest._id });
      setMessages((prev) => {
        const seen = new Set(prev.map((x) => x._id));
        const older = page.messages.filter((x) => !seen.has(x._id));
        return older.length ? [...older, ...prev] : prev;
      });
      setHasMore(page.hasMore);
    } catch {
      // keep what we have; scrolling again retries
    } finally {
      setLoadingOlder(false);
    }
  }, [orderId, messages, hasMore, loadingOlder]);

  useEffect(() => {
    load();
  }, [load]);

  // Clear this thread's unread badge as soon as it's opened.
  useEffect(() => {
    markRead(orderId).catch(() => {});
  }, [orderId]);

  // Live messages: append (de-duped by id, since the sender also gets an echo)
  // and mark the counterparty's incoming messages read while the thread is open.
  useChatEvents(orderId, (m) => {
    setMessages((prev) =>
      prev.some((x) => x._id === m._id) ? prev : [...prev, m]
    );
    if (m.sender?._id !== myId) markRead(orderId).catch(() => {});
  });

  const locked = order ? TERMINAL_STATUSES.includes(order.status) : false;

  const title = useMemo(() => {
    if (!order) return "Chat";
    if (user?.role === "seller") return order.buyer?.name || "Customer";
    return order.seller?.businessName || order.seller?.name || "Seller";
  }, [order, user?.role]);

  // Inverted list renders newest at the bottom, so feed it reversed data.
  const data = useMemo(() => [...messages].reverse(), [messages]);

  async function onSend() {
    const body = text.trim();
    if (!body || sending || locked) return;
    setSending(true);
    try {
      const msg = await sendMessage(orderId, body);
      setText("");
      setMessages((prev) =>
        prev.some((x) => x._id === msg._id) ? prev : [...prev, msg]
      );
    } catch (e: any) {
      toastError({
        title: "Couldn't send",
        message: e?.response?.data?.error ?? "Try again.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title={title}
        subtitle={
          order ? `Order #${order._id.slice(-5).toUpperCase()}` : undefined
        }
        leading={
          order ? (
            <Avatar
              uri={(user?.role === "seller" ? order.buyer : order.seller)?.avatar}
              name={title}
              size={36}
            />
          ) : undefined
        }
      />
      <View className="flex-1" style={{ paddingBottom: pad }}>
        {loading && messages.length === 0 ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#06b6d4" />
          </View>
        ) : messages.length === 0 ? (
          <View className="flex-1 items-center justify-center px-8">
            <View className="w-14 h-14 rounded-full bg-aqua-50 items-center justify-center mb-3">
              <Ionicons name="chatbubbles-outline" size={26} color="#06b6d4" />
            </View>
            <Text className="text-sm font-semibold text-gray-900">
              No messages yet
            </Text>
            <Text className="text-xs text-gray-400 text-center mt-1">
              Coordinate your delivery address and timing here — no phone number
              needed.
            </Text>
          </View>
        ) : (
          <FlatList
            data={data}
            inverted
            keyExtractor={(m) => m._id}
            contentContainerStyle={{ paddingVertical: 12 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            ListFooterComponent={
              loadingOlder ? (
                <View className="py-3 items-center">
                  <ActivityIndicator color="#06b6d4" size="small" />
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              const mine = item.sender?._id === myId;
              return (
                <View
                  className={`px-4 my-1 ${mine ? "items-end" : "items-start"}`}
                >
                  <View
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${
                      mine ? "bg-aqua-500" : "bg-gray-100"
                    }`}
                  >
                    <Text
                      className={`text-sm ${
                        mine ? "text-white" : "text-gray-900"
                      }`}
                    >
                      {item.text}
                    </Text>
                    <Text
                      className={`text-[10px] mt-1 ${
                        mine ? "text-aqua-100" : "text-gray-400"
                      }`}
                    >
                      {fmtTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {locked ? (
          <View className="px-5 py-4 border-t border-gray-100 bg-gray-50 flex-row items-center gap-2">
            <Ionicons name="lock-closed" size={15} color="#9ca3af" />
            <Text className="text-xs text-gray-500 flex-1">
              This chat is closed because the order is complete.
            </Text>
          </View>
        ) : (
          <View className="px-3 py-2.5 border-t border-gray-100 flex-row items-end gap-2">
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Message..."
              placeholderTextColor="#9ca3af"
              multiline
              maxLength={1000}
              className="flex-1 bg-gray-100 rounded-2xl px-4 py-2.5 text-sm text-gray-900"
              style={{ maxHeight: 120 }}
            />
            <TouchableOpacity
              onPress={onSend}
              disabled={sending || !text.trim()}
              className={`w-11 h-11 rounded-full items-center justify-center ${
                sending || !text.trim() ? "bg-aqua-300" : "bg-aqua-500"
              }`}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Ionicons name="send" size={18} color="#fff" />
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Screen>
  );
}
