import { useCallback } from "react";
import { View, Text, Image, ScrollView, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useAuth } from "../../lib/auth-context";
import { useApi } from "../../lib/useApi";
import { getMyStats, WatermanStats } from "../../api/watermen";

type MenuItem = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  sub?: string;
  color: string;
  bg: string;
  onPress: () => void;
};

export default function WatermanProfile() {
  const { user, avatarUri, signOut } = useAuth();
  const router = useRouter();

  const statsFetcher = useCallback(() => getMyStats(), []);
  const { data: stats } = useApi<WatermanStats>(statsFetcher);

  const deliveries = user?.deliveryCount ?? 0;

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "W";

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/welcome");
  }

  const menu: MenuItem[] = [
    {
      icon: "person-outline",
      label: "Edit Profile",
      sub: "Update name and photo",
      color: "#10b981", bg: "#ecfdf5",
      onPress: () => router.push("/(waterman)/edit-profile"),
    },
    {
      icon: "cube-outline",
      label: "Inventory & Pricing",
      sub: "Manage your jar items",
      color: "#3b82f6", bg: "#eff6ff",
      onPress: () => router.push("/(waterman)/inventory"),
    },
    {
      icon: "map-outline",
      label: "Service Area",
      sub: "Delivery radius & location",
      color: "#f59e0b", bg: "#fffbeb",
      onPress: () => router.push("/(waterman)/service-area"),
    },
    {
      icon: "card-outline",
      label: "Payment Details",
      sub: "Your UPI ID & QR for customers",
      color: "#8b5cf6", bg: "#f5f3ff",
      onPress: () => router.push("/(waterman)/payouts"),
    },
    {
      icon: "star-outline",
      label: "Reviews",
      sub: "Customer ratings & feedback",
      color: "#eab308", bg: "#fefce8",
      onPress: () => router.push("/(waterman)/reviews"),
    },
    {
      icon: "notifications-outline",
      label: "Notifications",
      sub: "View alerts and updates",
      color: "#06b6d4", bg: "#ecfeff",
      onPress: () => router.push("/(waterman)/notifications"),
    },
    {
      icon: "help-circle-outline",
      label: "Help & Support",
      sub: "FAQs and contact us",
      color: "#ec4899", bg: "#fdf2f8",
      onPress: () => router.push("/(waterman)/support"),
    },
  ];

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">

        {/* Profile header */}
        <View className="items-center px-5 pt-6 pb-4">
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              className="mb-3"
              style={{ width: 96, height: 96, borderRadius: 999 }}
            />
          ) : (
            <View className="w-24 h-24 rounded-full bg-emerald-500 items-center justify-center mb-3">
              <Text className="text-white font-bold text-3xl">{initials}</Text>
            </View>
          )}
          <Text className="text-xl font-bold text-gray-900">{user?.name ?? "Waterman"}</Text>
          <Text className="text-sm text-gray-500">{user?.email}</Text>
          {user?.businessName ? (
            <Text className="text-xs text-gray-400 mt-0.5">{user.businessName}</Text>
          ) : null}
          <View className="bg-emerald-100 rounded-full px-3 py-1 mt-2 flex-row items-center gap-1">
            <Text className="text-xs font-semibold text-emerald-700">🚚 Waterman</Text>
          </View>
        </View>

        {/* Stats */}
        <View className="mx-5 bg-gray-50 rounded-2xl p-4 flex-row">
          <View className="flex-1 items-center">
            <Text className="text-2xl font-bold text-gray-900">{deliveries}</Text>
            <Text className="text-xs text-gray-500">Deliveries</Text>
          </View>
          <View className="w-px bg-gray-200" />
          <View className="flex-1 items-center">
            <Text className="text-2xl font-bold text-gray-900">
              {deliveries > 0 ? `${(user?.rating ?? 5).toFixed(1)}★` : "New"}
            </Text>
            <Text className="text-xs text-gray-500">Rating</Text>
          </View>
          <View className="w-px bg-gray-200" />
          <View className="flex-1 items-center">
            <Text className="text-2xl font-bold text-gray-900">
              ₹{stats?.month.earnings ?? 0}
            </Text>
            <Text className="text-xs text-gray-500">This month</Text>
          </View>
        </View>

        {/* Menu */}
        <View className="px-5 mt-6 gap-2">
          {menu.map((item) => (
            <TouchableOpacity
              key={item.label}
              activeOpacity={0.7}
              onPress={item.onPress}
              className="bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center gap-3"
            >
              <View
                className="w-10 h-10 rounded-xl items-center justify-center"
                style={{ backgroundColor: item.bg }}
              >
                <Ionicons name={item.icon} size={18} color={item.color} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-gray-900">{item.label}</Text>
                {item.sub && <Text className="text-xs text-gray-400">{item.sub}</Text>}
              </View>
              <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
            </TouchableOpacity>
          ))}
        </View>

        {/* Sign out */}
        <View className="px-5 mt-6 mb-10">
          <TouchableOpacity
            onPress={handleSignOut}
            className="border border-red-200 rounded-2xl py-3 items-center"
          >
            <Text className="text-red-500 font-semibold text-sm">Sign Out</Text>
          </TouchableOpacity>
          <Text className="text-center text-xs text-gray-300 mt-4">AquaFlow v1.0.0</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
