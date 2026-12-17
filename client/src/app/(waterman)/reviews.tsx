import { useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { listMyReviews, MyReviews } from "../../api/reviews";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
  });
}

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View className="flex-row items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons
          key={n}
          name={n <= value ? "star" : "star-outline"}
          size={size}
          color="#f59e0b"
        />
      ))}
    </View>
  );
}

function initialsOf(name?: string) {
  if (!name) return "C";
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function ReviewsScreen() {
  const fetcher = useCallback(() => listMyReviews(), []);
  const { data, loading, refetch } = useApi<MyReviews>(fetcher, {
    intervalMs: 15000,
  });

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const summary = data?.summary;
  const reviews = data?.reviews ?? [];
  const count = summary?.count ?? 0;

  return (
    <Screen>
      <ScreenHeader title="Customer Reviews" />

      {loading && !data ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#10b981" />
        </View>
      ) : count === 0 ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={refetch} />
          }
        >
          <View className="flex-1 items-center justify-center gap-3 px-10 py-24">
            <View className="w-16 h-16 bg-amber-50 rounded-3xl items-center justify-center">
              <Ionicons name="star-outline" size={26} color="#f59e0b" />
            </View>
            <Text className="text-base font-bold text-gray-900">
              No reviews yet
            </Text>
            <Text className="text-sm text-gray-500 text-center leading-5">
              Reviews from your customers will appear here after you complete
              deliveries.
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
          {/* Summary */}
          <View className="mx-5 mt-4 bg-amber-50 rounded-3xl p-5 flex-row items-center gap-5">
            <View className="items-center">
              <Text className="text-4xl font-bold text-gray-900">
                {(summary?.average ?? 0).toFixed(1)}
              </Text>
              <Stars value={Math.round(summary?.average ?? 0)} size={14} />
              <Text className="text-xs text-gray-500 mt-1">
                {count} review{count === 1 ? "" : "s"}
              </Text>
            </View>
            <View className="flex-1 gap-1">
              {[5, 4, 3, 2, 1].map((star) => {
                const n =
                  summary?.distribution?.[
                    String(star) as "1" | "2" | "3" | "4" | "5"
                  ] ?? 0;
                const pct = count ? (n / count) * 100 : 0;
                return (
                  <View key={star} className="flex-row items-center gap-2">
                    <Text className="text-xs text-gray-500 w-3">{star}</Text>
                    <Ionicons name="star" size={10} color="#f59e0b" />
                    <View className="flex-1 h-2 bg-white rounded-full overflow-hidden">
                      <View
                        className="h-2 bg-amber-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </View>
                    <Text className="text-xs text-gray-400 w-5 text-right">
                      {n}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* List */}
          <View className="px-5 mt-6 mb-10 gap-3">
            <Text className="text-base font-bold text-gray-900">
              What customers say
            </Text>
            {reviews.map((r) => (
              <View key={r._id} className="bg-gray-50 rounded-2xl p-4">
                <View className="flex-row items-center gap-3 mb-2">
                  <View className="w-9 h-9 bg-emerald-100 rounded-full items-center justify-center">
                    <Text className="text-xs font-bold text-emerald-700">
                      {initialsOf(r.student?.name)}
                    </Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-gray-900">
                      {r.student?.name ?? "Customer"}
                    </Text>
                    <Text className="text-xs text-gray-400">
                      {timeAgo(r.createdAt)}
                    </Text>
                  </View>
                  <Stars value={r.rating} size={14} />
                </View>
                {r.comment ? (
                  <Text className="text-sm text-gray-700 leading-5">
                    {r.comment}
                  </Text>
                ) : (
                  <Text className="text-sm text-gray-400 italic">
                    No comment added.
                  </Text>
                )}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
