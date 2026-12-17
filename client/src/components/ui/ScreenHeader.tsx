import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  right?: React.ReactNode;
  // Optional element rendered just before the title (e.g. a counterparty
  // avatar in the chat header).
  leading?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, showBack = true, right, leading }: ScreenHeaderProps) {
  const router = useRouter();
  return (
    <View className="px-5 pt-4 pb-3 flex-row items-center gap-3 border-b border-gray-100">
      {showBack && (
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center"
        >
          <Ionicons name="chevron-back" size={20} color="#374151" />
        </TouchableOpacity>
      )}
      {leading}
      <View className="flex-1">
        <Text className="text-lg font-bold text-gray-900">{title}</Text>
        {subtitle ? (
          <Text className="text-xs text-gray-400">{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
