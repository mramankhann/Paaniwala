import { useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { useAuth } from "../../lib/auth-context";
import { logoutAllDevices } from "../../api/auth";
import { AQUA, AQUA_BG } from "../../lib/theme";
import { toastError } from "../../lib/toast";

type MenuItem = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  sub?: string;
  color: string;
  bg: string;
  onPress: () => void;
};

export default function BuyerProfile() {
  const { user, avatarUri, signOut } = useAuth();
  const router = useRouter();
  const [signingOutAll, setSigningOutAll] = useState(false);

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/welcome");
  }

  function confirmSignOutAll() {
    Alert.alert(
      "Sign out from all devices?",
      "You'll be signed out here and on every other phone or browser where you're logged in. You'll need to sign in again on each device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out everywhere",
          style: "destructive",
          onPress: signOutEverywhere,
        },
      ]
    );
  }

  async function signOutEverywhere() {
    setSigningOutAll(true);
    try {
      // Revoke every session server-side (bumps tokenVersion) while our token is
      // still valid, then tear down this device's local session.
      await logoutAllDevices();
      await signOut();
      router.replace("/(auth)/welcome");
    } catch (e: any) {
      // Security action didn't complete — stay signed in so the user can retry.
      setSigningOutAll(false);
      toastError({
        title: "Couldn't sign out",
        message:
          e?.response?.data?.error ||
          "Something went wrong. Check your connection and try again.",
      });
    }
  }

  const menu: MenuItem[] = [
    {
      icon: "person-outline",
      label: "Edit Profile",
      sub: "Update name and photo",
      color: AQUA, bg: AQUA_BG,
      onPress: () => router.push("/(buyer)/edit-profile"),
    },
    {
      icon: "location-outline",
      label: "Saved Addresses",
      sub: "Manage delivery locations",
      color: "#10b981", bg: "#ecfdf5",
      onPress: () => router.push("/(buyer)/addresses"),
    },
    {
      icon: "notifications-outline",
      label: "Notifications",
      sub: "View alerts and updates",
      color: "#f59e0b", bg: "#fffbeb",
      onPress: () => router.push("/(buyer)/notifications"),
    },
    {
      icon: "help-circle-outline",
      label: "Help & Support",
      sub: "FAQs and contact us",
      color: "#8b5cf6", bg: "#f5f3ff",
      onPress: () => router.push("/(buyer)/support"),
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
            <View className="w-24 h-24 rounded-full bg-aqua-500 items-center justify-center mb-3">
              <Text className="text-white font-bold text-3xl">{initials}</Text>
            </View>
          )}
          <Text className="text-xl font-bold text-gray-900">{user?.name ?? "Buyer"}</Text>
          <Text className="text-sm text-gray-500">{user?.email}</Text>
          {user?.phone ? (
            <Text className="text-xs text-gray-400 mt-0.5">+91 {user.phone}</Text>
          ) : null}
          <View className="bg-aqua-100 rounded-full px-3 py-1 mt-2">
            <Text className="text-xs font-semibold text-aqua-600">🛒 Buyer</Text>
          </View>
        </View>

        {/* Stats */}
        <View className="mx-5 bg-gray-50 rounded-2xl p-4 flex-row">
          <View className="flex-1 items-center">
            <Text className="text-2xl font-bold text-gray-900">
              {(user?.addresses ?? []).length}
            </Text>
            <Text className="text-xs text-gray-500">Addresses</Text>
          </View>
          <View className="w-px bg-gray-200" />
          <View className="flex-1 items-center">
            <Text className="text-2xl font-bold text-gray-900">
              {user?.location ? "✓" : "—"}
            </Text>
            <Text className="text-xs text-gray-500">Location</Text>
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
            disabled={signingOutAll}
            className="border border-red-200 rounded-2xl py-3 items-center"
          >
            <Text className="text-red-500 font-semibold text-sm">Sign Out</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={confirmSignOutAll}
            disabled={signingOutAll}
            activeOpacity={0.7}
            className="mt-3 py-3 flex-row items-center justify-center gap-2"
          >
            {signingOutAll ? (
              <ActivityIndicator size="small" color="#ef4444" />
            ) : (
              <Ionicons name="log-out-outline" size={16} color="#ef4444" />
            )}
            <Text className="text-red-500 font-medium text-sm">
              {signingOutAll ? "Signing out…" : "Sign out from all devices"}
            </Text>
          </TouchableOpacity>
          <Text className="text-center text-[11px] text-gray-400 mt-1 px-6 leading-4">
            Ends your sessions everywhere. Use this if you lost a device.
          </Text>

          <Text className="text-center text-xs text-gray-300 mt-5">Paani Wala v1.0.0</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
