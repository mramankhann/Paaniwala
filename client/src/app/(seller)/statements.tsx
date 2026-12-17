import { useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { listStatements, StatementSummary } from "../../api/sellers";

// Indian digit grouping (e.g. 12,34,567) without relying on Intl, which is
// unreliable on Hermes/Android.
function inr(n: number) {
  const s = Math.round(n).toString();
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  if (digits.length <= 3) return (neg ? "-" : "") + digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + "," + last3;
}

export default function StatementsScreen() {
  const router = useRouter();
  const fetcher = useCallback(() => listStatements(), []);
  const { data, loading, refetch } = useApi<StatementSummary[]>(fetcher, {
    intervalMs: 60000,
  });

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const statements = data ?? [];
  const totalEarnings = statements.reduce((sum, m) => sum + m.earnings, 0);
  const totalDeliveries = statements.reduce((sum, m) => sum + m.deliveries, 0);

  return (
    <Screen>
      <ScreenHeader title="Payout History" subtitle="Monthly settlement statements" />

      {loading && !data ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#06b6d4" />
        </View>
      ) : statements.length === 0 ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={refetch} />
          }
        >
          <View className="flex-1 items-center justify-center gap-3 px-10 py-24">
            <View className="w-16 h-16 bg-aqua-50 rounded-3xl items-center justify-center">
              <Ionicons name="receipt-outline" size={26} color="#06b6d4" />
            </View>
            <Text className="text-base font-bold text-gray-900">
              No statements yet
            </Text>
            <Text className="text-sm text-gray-500 text-center leading-5">
              Once you complete deliveries, each month&apos;s earnings record
              will appear here.
            </Text>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          className="flex-1"
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={refetch} />
          }
        >
          {/* Lifetime summary */}
          <View className="mx-5 mt-4 bg-aqua-500 rounded-3xl p-6">
            <Text className="text-aqua-100 text-sm font-medium">
              Total collected
            </Text>
            <Text className="text-white text-4xl font-bold mt-2">
              ₹{inr(totalEarnings)}
            </Text>
            <View className="flex-row gap-2 mt-4">
              <View className="bg-white/15 rounded-xl px-3 py-1.5 flex-row items-center gap-1">
                <Ionicons name="bicycle" size={12} color="#a7f3d0" />
                <Text className="text-aqua-100 text-xs">
                  {totalDeliveries} deliveries
                </Text>
              </View>
              <View className="bg-white/15 rounded-xl px-3 py-1.5 flex-row items-center gap-1">
                <Ionicons name="calendar-outline" size={12} color="#a7f3d0" />
                <Text className="text-aqua-100 text-xs">
                  {statements.length} month{statements.length === 1 ? "" : "s"}
                </Text>
              </View>
            </View>
          </View>

          {/* Month list */}
          <View className="px-5 mt-6 mb-10">
            <Text className="text-base font-bold text-gray-900 mb-3">
              Monthly statements
            </Text>
            <View className="bg-gray-50 rounded-2xl overflow-hidden">
              {statements.map((m, i) => (
                <TouchableOpacity
                  key={m.period}
                  onPress={() =>
                    router.push({
                      pathname: "/(seller)/statement",
                      params: { period: m.period },
                    })
                  }
                  className={`flex-row items-center gap-3 p-4 ${
                    i !== statements.length - 1
                      ? "border-b border-gray-200"
                      : ""
                  }`}
                >
                  <View className="w-10 h-10 bg-white rounded-full items-center justify-center">
                    <Ionicons
                      name="document-text-outline"
                      size={16}
                      color="#06b6d4"
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-gray-900">
                      {m.label}
                    </Text>
                    <Text className="text-xs text-gray-400">
                      {m.deliveries} deliver{m.deliveries === 1 ? "y" : "ies"}
                    </Text>
                  </View>
                  <Text className="text-sm font-bold text-aqua-600">
                    ₹{inr(m.earnings)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
