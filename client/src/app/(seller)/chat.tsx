import { View, Text } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ChatThread } from "../../components/chat/ChatThread";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";

export default function SellerChatScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (!id) {
    return (
      <Screen>
        <ScreenHeader title="Chat" />
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-gray-400">Missing order.</Text>
        </View>
      </Screen>
    );
  }
  return <ChatThread orderId={id} />;
}
