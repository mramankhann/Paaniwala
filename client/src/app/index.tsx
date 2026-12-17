import { useEffect } from "react";
import { View, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../lib/auth-context";
import { AQUA } from "../lib/theme";

export default function RootIndex() {
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!token || !user) {
      router.replace("/(auth)/welcome");
    } else if (user.role === "buyer") {
      router.replace("/(buyer)");
    } else {
      router.replace("/(seller)");
    }
  }, [loading, token, user]);

  return (
    <View className="flex-1 items-center justify-center bg-white">
      <ActivityIndicator size="large" color={AQUA} />
    </View>
  );
}
