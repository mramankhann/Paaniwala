import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Linking,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { sendSupportMessage, SupportMessage } from "../../api/support";
import { useKeyboardHeight } from "../../lib/useKeyboardHeight";
import { AQUA, GRAY_ICON } from "../../lib/theme";

interface UIMessage extends SupportMessage {
  id: string;
}

const GREETING =
  "Hi! I'm the Paani Wala assistant. I can help you with receiving and delivering orders, going online, Cash-on-Delivery payments, your earnings and your account. What do you need?";

const QUICK_REPLIES = [
  "How do I go online to get orders?",
  "How does Cash on Delivery work?",
  "How do I update my prices?",
  "Where do I see my earnings?",
];

let idSeq = 0;
const nextId = () => `m${Date.now()}_${idSeq++}`;

export default function SellerSupportChatScreen() {
  const [messages, setMessages] = useState<UIMessage[]>([
    { id: nextId(), role: "assistant", content: GREETING },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  // KeyboardAvoidingView is unreliable in Expo Go on Android edge-to-edge, so we
  // measure the keyboard and pad the content up ourselves. Subtract the bottom
  // safe-area the Screen already reserves, plus a small gap so the composer
  // doesn't sit flush against the keyboard. Zero when the keyboard is closed.
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const pad = kb > 0 ? Math.max(kb - insets.bottom, 0) + 45 : 0;

  useEffect(() => {
    if (kb > 0) scrollRef.current?.scrollToEnd({ animated: true });
  }, [kb]);

  const showQuickReplies = messages.length <= 1 && !sending;

  function humanFallback() {
    Alert.alert("Talk to a human", "Reach our partner support team directly.", [
      {
        text: "Call us",
        onPress: () => Linking.openURL("tel:+919140771145"),
      },
      {
        text: "Email us",
        onPress: () => Linking.openURL("mailto:partners@aquaflow.app"),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function send(textArg?: string) {
    const body = (textArg ?? input).trim();
    if (!body || sending) return;

    const userMsg: UIMessage = { id: nextId(), role: "user", content: body };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setSending(true);

    try {
      // Forward only role/content; the backend caps the history upstream.
      const history: SupportMessage[] = next.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const reply = await sendSupportMessage(history);
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: "assistant", content: reply },
      ]);
    } catch (e: any) {
      const msg =
        e?.response?.status === 503
          ? "The assistant is unavailable right now. Please use Call us or Email us."
          : "Sorry, I'm having trouble responding. Please try again, or use Call us / Email us.";
      setMessages((prev) => [
        ...prev,
        { id: nextId(), role: "assistant", content: msg },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title="Paani Wala Assistant"
        subtitle="AI-powered support"
        right={
          <TouchableOpacity
            onPress={humanFallback}
            className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center"
          >
            <Ionicons name="headset-outline" size={18} color={AQUA} />
          </TouchableOpacity>
        }
      />

      <View className="flex-1" style={{ paddingBottom: pad }}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerStyle={{ paddingVertical: 14 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {/* Disclaimer */}
          <View className="mx-5 mb-3 flex-row items-center gap-1.5 justify-center">
            <Ionicons name="sparkles" size={11} color={GRAY_ICON} />
            <Text className="text-[11px] text-gray-400 text-center">
              AI assistant · answers may not always be perfect
            </Text>
          </View>

          {messages.map((m) => {
            const mine = m.role === "user";
            return (
              <View
                key={m.id}
                className={`px-4 my-1 flex-row ${
                  mine ? "justify-end" : "justify-start"
                }`}
              >
                {!mine && (
                  <View className="w-7 h-7 rounded-full bg-aqua-50 items-center justify-center mr-2 mt-0.5">
                    <Ionicons name="sparkles" size={13} color={AQUA} />
                  </View>
                )}
                <View
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 ${
                    mine ? "bg-aqua-500" : "bg-gray-100"
                  }`}
                >
                  <Text
                    className={`text-sm leading-5 ${
                      mine ? "text-white" : "text-gray-900"
                    }`}
                  >
                    {m.content}
                  </Text>
                </View>
              </View>
            );
          })}

          {/* Typing indicator */}
          {sending && (
            <View className="px-4 my-1 flex-row justify-start">
              <View className="w-7 h-7 rounded-full bg-aqua-50 items-center justify-center mr-2">
                <Ionicons name="sparkles" size={13} color={AQUA} />
              </View>
              <View className="bg-gray-100 rounded-2xl px-4 py-3">
                <ActivityIndicator color={AQUA} size="small" />
              </View>
            </View>
          )}

          {/* Quick replies (only before the first question) */}
          {showQuickReplies && (
            <View className="px-4 mt-3 gap-2">
              {QUICK_REPLIES.map((q) => (
                <TouchableOpacity
                  key={q}
                  onPress={() => send(q)}
                  className="self-start border border-aqua-200 bg-aqua-50 rounded-full px-4 py-2"
                  activeOpacity={0.7}
                >
                  <Text className="text-sm text-aqua-700 font-medium">{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Composer */}
        <View className="px-3 py-2.5 border-t border-gray-100 flex-row items-end gap-2">
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about orders, earnings, going online..."
            placeholderTextColor="#9ca3af"
            multiline
            maxLength={1000}
            className="flex-1 bg-gray-100 rounded-2xl px-4 py-2.5 text-sm text-gray-900"
            style={{ maxHeight: 120 }}
            onSubmitEditing={() => send()}
          />
          <TouchableOpacity
            onPress={() => send()}
            disabled={sending || !input.trim()}
            className={`w-11 h-11 rounded-full items-center justify-center ${
              sending || !input.trim() ? "bg-aqua-300" : "bg-aqua-500"
            }`}
          >
            {sending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="send" size={18} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Screen>
  );
}
