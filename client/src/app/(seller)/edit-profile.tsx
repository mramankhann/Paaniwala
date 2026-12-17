import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Avatar } from "../../components/ui/Avatar";
import { useAuth } from "../../lib/auth-context";
import { updateMe } from "../../api/auth";
import { pickImageBase64 } from "../../lib/avatar";
import { toastError } from "../../lib/toast";

export default function SellerEditProfile() {
  const { user, avatarUri, setLocalUser } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const [businessName, setBusinessName] = useState(user?.businessName ?? "");
  const [loading, setLoading] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);

  // Upload (or clear) the profile photo. It's saved on the server so buyers
  // see it too — not just this device.
  async function saveAvatar(avatar: string | null) {
    try {
      setPhotoSaving(true);
      const updated = await updateMe({ avatar });
      await setLocalUser(updated);
    } catch (e: any) {
      toastError({
        title: "Couldn't update photo",
        message: e?.response?.data?.error || "Something went wrong. Please try again.",
      });
    } finally {
      setPhotoSaving(false);
    }
  }

  async function changePhoto() {
    const res = await pickImageBase64();
    if (res.ok) {
      await saveAvatar(res.dataUri);
    } else if (res.reason !== "canceled") {
      toastError({ title: "Couldn't update photo", message: res.message });
    }
  }

  async function save() {
    const trimmedName = name.trim();
    const trimmedBusiness = businessName.trim();
    if (!trimmedName) {
      toastError({ title: "Name required", message: "Please enter your name." });
      return;
    }
    if (!trimmedBusiness) {
      toastError({
        title: "Business name required",
        message: "Please enter your business name.",
      });
      return;
    }
    setLoading(true);
    try {
      const updated = await updateMe({
        name: trimmedName,
        businessName: trimmedBusiness,
      });
      // Persist the server's fresh user into auth context + storage so the
      // dashboard/profile reflect the change immediately.
      await setLocalUser(updated);
      router.back();
    } catch (e: any) {
      toastError({
        title: "Couldn't save",
        message: e?.response?.data?.error || "Something went wrong. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Edit Profile" />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1 px-5 pt-4">
        <View className="items-center mb-6">
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={changePhoto}
            disabled={photoSaving}
            className="mb-3"
          >
            <Avatar uri={avatarUri} name={name} size={96} bg="#06b6d4" color="#fff" fallback="W" />
            {photoSaving && (
              <View
                style={{
                  position: "absolute",
                  width: 96,
                  height: 96,
                  borderRadius: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(0,0,0,0.35)",
                }}
              >
                <ActivityIndicator color="#fff" />
              </View>
            )}
            <View className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-aqua-600 items-center justify-center border-2 border-white">
              <Text className="text-white text-xs">✎</Text>
            </View>
          </TouchableOpacity>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={changePhoto}
              disabled={photoSaving}
              className="bg-gray-100 rounded-full px-4 py-2"
            >
              <Text className="text-sm font-semibold text-gray-700">Change photo</Text>
            </TouchableOpacity>
            {avatarUri ? (
              <TouchableOpacity
                onPress={() => saveAvatar(null)}
                disabled={photoSaving}
                className="bg-gray-100 rounded-full px-4 py-2"
              >
                <Text className="text-sm font-semibold text-red-500">Remove</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View className="gap-4 mb-6">
          <Input
            label="Full Name"
            placeholder="Enter your name"
            value={name}
            onChangeText={setName}
          />
          <Input
            label="Business Name"
            placeholder="e.g. Ramesh Water Supply"
            value={businessName}
            onChangeText={setBusinessName}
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
