import { useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";

const FAQS = [
  { q: "How long does delivery take?", a: "Most orders arrive in 20–30 minutes. ETA is shown before you place the order." },
  { q: "How do I track my order?", a: "Open the Orders tab and tap any active order to see live tracking and status updates." },
  { q: "What payment methods can I use?", a: "Pay cash on delivery when your order arrives — no prepayment required." },
  { q: "What if my order is delayed?", a: "Contact the seller directly from the order detail screen, or reach out to our support team." },
  { q: "How do I cancel an order?", a: "You can cancel from the order detail screen as long as it hasn't been picked up yet." },
];

export default function SupportScreen() {
  const router = useRouter();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <Screen>
      <ScreenHeader title="Help & Support" />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">

        {/* Contact options */}
        <View className="px-5 pt-4">
          <Text className="text-base font-bold text-gray-900 mb-3">Get in touch</Text>
          <View className="flex-row gap-3">
            <TouchableOpacity
              onPress={() => Linking.openURL("tel:+919140771145")}
              className="flex-1 bg-green-50 rounded-2xl p-4 items-center gap-2"
            >
              <View className="w-10 h-10 bg-green-500 rounded-full items-center justify-center">
                <Ionicons name="call" size={18} color="#fff" />
              </View>
              <Text className="text-sm font-semibold text-gray-900">Call us</Text>
              <Text className="text-xs text-gray-500">8 AM – 10 PM</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => Linking.openURL("mailto:support@aquaflow.app")}
              className="flex-1 bg-aqua-50 rounded-2xl p-4 items-center gap-2"
            >
              <View className="w-10 h-10 bg-aqua-500 rounded-full items-center justify-center">
                <Ionicons name="mail" size={18} color="#fff" />
              </View>
              <Text className="text-sm font-semibold text-gray-900">Email us</Text>
              <Text className="text-xs text-gray-500">Reply in 24h</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => router.push("/(buyer)/support-chat" as any)}
            activeOpacity={0.85}
            className="bg-violet-50 rounded-2xl p-4 mt-3 flex-row items-center gap-3"
          >
            <View className="w-10 h-10 bg-violet-500 rounded-full items-center justify-center">
              <Ionicons name="sparkles" size={18} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-gray-900">Chat with AI assistant</Text>
              <Text className="text-xs text-gray-500">Instant answers, 24/7</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
          </TouchableOpacity>
        </View>

        {/* FAQs */}
        <View className="px-5 mt-6 mb-8">
          <Text className="text-base font-bold text-gray-900 mb-3">Frequently Asked Questions</Text>
          <View className="gap-2">
            {FAQS.map((faq, i) => {
              const open = openIdx === i;
              return (
                <TouchableOpacity
                  key={i}
                  activeOpacity={0.7}
                  onPress={() => setOpenIdx(open ? null : i)}
                  className="bg-gray-50 rounded-2xl p-4"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-semibold text-gray-900 flex-1 pr-2">{faq.q}</Text>
                    <Ionicons
                      name={open ? "chevron-up" : "chevron-down"}
                      size={16}
                      color="#6b7280"
                    />
                  </View>
                  {open && (
                    <Text className="text-xs text-gray-600 mt-2 leading-5">{faq.a}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
