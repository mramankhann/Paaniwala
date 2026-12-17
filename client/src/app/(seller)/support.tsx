import { useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";

const FAQS = [
  { q: "How do I receive orders?", a: "Make sure you're online (Service Area screen). New orders appear in the Orders tab and as push notifications." },
  { q: "When do I get paid?", a: "Payouts are processed daily at 6:30 PM via your selected UPI or bank account. Minimum payout is ₹100." },
  { q: "How is delivery fee calculated?", a: "You earn ₹10 base + ₹2/km. Tips from customers are 100% yours." },
  { q: "What if a customer cancels?", a: "If they cancel before you start delivery, you don't earn the fee. If you've already started, contact support." },
  { q: "How do I update my pricing?", a: "Go to Inventory & Pricing in your profile to change prices and stock for each item." },
];

export default function SellerSupport() {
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
              <Text className="text-xs text-gray-500">24/7 partner line</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => Linking.openURL("mailto:partners@aquaflow.app")}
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
            onPress={() => router.push("/(seller)/support-chat" as any)}
            activeOpacity={0.85}
            className="bg-aqua-50 rounded-2xl p-4 mt-3 flex-row items-center gap-3"
          >
            <View className="w-10 h-10 bg-aqua-500 rounded-full items-center justify-center">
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
                    <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color="#6b7280" />
                  </View>
                  {open && <Text className="text-xs text-gray-600 mt-2 leading-5">{faq.a}</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
