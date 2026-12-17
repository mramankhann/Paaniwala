import { useState } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../lib/auth-context";
import { pickAvatarImage } from "../../lib/avatar";

export default function EditProfileScreen() {
  const { user, avatarUri, setAvatar } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [loading, setLoading] = useState(false);

  async function changePhoto() {
    const res = await pickAvatarImage(avatarUri);
    if (res.ok) {
      await setAvatar(res.uri);
    } else if (res.reason !== "canceled") {
      Alert.alert("Couldn't update photo", res.message);
    }
  }

  function save() {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      Alert.alert("Saved", "Profile updated (mock).", [
        { text: "OK", onPress: () => router.back() },
      ]);
    }, 700);
  }

  const initials = name
    ? name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  return (
    <Screen>
      <ScreenHeader title="Edit Profile" />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1 px-5 pt-4">
        <View className="items-center mb-6">
          <TouchableOpacity activeOpacity={0.8} onPress={changePhoto} className="mb-3">
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                style={{ width: 96, height: 96, borderRadius: 999 }}
              />
            ) : (
              <View className="w-24 h-24 rounded-full bg-blue-500 items-center justify-center">
                <Text className="text-white font-bold text-3xl">{initials}</Text>
              </View>
            )}
            <View className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-blue-600 items-center justify-center border-2 border-white">
              <Text className="text-white text-xs">✎</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={changePhoto}
            className="bg-gray-100 rounded-full px-4 py-2"
          >
            <Text className="text-sm font-semibold text-gray-700">Change photo</Text>
          </TouchableOpacity>
        </View>

        <View className="gap-4 mb-6">
          <Input
            label="Full Name"
            placeholder="Enter your name"
            value={name}
            onChangeText={setName}
          />
          <Input
            label="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <View>
            <Text className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
              Phone Number
            </Text>
            <View className="bg-gray-100 rounded-xl px-4 py-4 flex-row items-center justify-between">
              <Text className="text-base text-gray-700">{user?.phone}</Text>
              <Text className="text-xs text-gray-400">Cannot change</Text>
            </View>
          </View>
        </View>

        <Button label="Save Changes" loading={loading} onPress={save} />
      </ScrollView>
    </Screen>
  );
}
