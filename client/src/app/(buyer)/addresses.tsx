import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useAuth } from "../../lib/auth-context";
import {
  addAddress,
  removeAddress,
  setDefaultAddress,
  SavedAddress,
} from "../../api/auth";
import { AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

type AddressType = SavedAddress["type"];

const TYPE_META: Record<
  AddressType,
  { icon: React.ComponentProps<typeof Ionicons>["name"]; color: string; label: string }
> = {
  home: { icon: "home", color: AQUA, label: "Home" },
  hostel: { icon: "school", color: "#8b5cf6", label: "Hostel" },
  office: { icon: "briefcase", color: "#f59e0b", label: "Office" },
  other: { icon: "location", color: "#10b981", label: "Other" },
};

export default function AddressesScreen() {
  const { user, setLocalUser } = useAuth();
  const addresses = user?.addresses ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [line, setLine] = useState("");
  const [type, setType] = useState<AddressType>("home");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  function openAdd() {
    setLabel("");
    setLine("");
    setType("home");
    setModalOpen(true);
  }

  async function save() {
    if (!label.trim() || !line.trim()) {
      toastError({
        title: "Required",
        message: "Please enter a label and full address.",
      });
      return;
    }
    try {
      setSaving(true);
      const updated = await addAddress({
        label: label.trim(),
        line: line.trim(),
        type,
        isDefault: addresses.length === 0,
      });
      await setLocalUser(updated);
      setModalOpen(false);
    } catch (e: any) {
      toastError({
        title: "Couldn't save address",
        message: e?.response?.data?.error ?? "Try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function makeDefault(id: string) {
    try {
      setBusyId(id);
      const updated = await setDefaultAddress(id);
      await setLocalUser(updated);
    } catch (e: any) {
      toastError({
        title: "Couldn't update",
        message: e?.response?.data?.error ?? "Try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function confirmDelete(id: string) {
    Alert.alert("Delete address?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setBusyId(id);
            const updated = await removeAddress(id);
            await setLocalUser(updated);
          } catch (e: any) {
            toastError({
              title: "Couldn't delete",
              message: e?.response?.data?.error ?? "Try again.",
            });
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Saved Addresses" subtitle="Pick where we deliver" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
      >
        <View className="gap-3 pb-4">
          {addresses.length === 0 ? (
            <View className="bg-gray-50 rounded-2xl p-8 items-center mt-4">
              <Text className="text-3xl mb-2">📍</Text>
              <Text className="text-sm text-gray-500 font-medium">
                No saved addresses
              </Text>
              <Text className="text-xs text-gray-400 mt-1 text-center">
                Add an address to speed up future orders.
              </Text>
            </View>
          ) : (
            addresses.map((a) => {
              const meta = TYPE_META[a.type] ?? TYPE_META.other;
              const busy = busyId === a._id;
              return (
                <View
                  key={a._id}
                  className="bg-white border border-gray-100 rounded-2xl p-4 gap-3"
                >
                  <View className="flex-row items-start gap-3">
                    <View
                      className="w-10 h-10 rounded-xl items-center justify-center"
                      style={{ backgroundColor: meta.color + "20" }}
                    >
                      <Ionicons name={meta.icon} size={18} color={meta.color} />
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-bold text-gray-900">
                          {a.label}
                        </Text>
                        {a.isDefault && (
                          <View className="bg-aqua-100 rounded-full px-2 py-0.5">
                            <Text className="text-xs font-semibold text-aqua-600">
                              Default
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text className="text-xs text-gray-500 mt-1">
                        {a.line}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row gap-2 pt-2 border-t border-gray-100">
                    {!a.isDefault && (
                      <TouchableOpacity
                        disabled={busy}
                        onPress={() => makeDefault(a._id)}
                        className="flex-1 bg-aqua-50 rounded-xl py-2 items-center"
                      >
                        <Text className="text-xs font-semibold text-aqua-600">
                          {busy ? "..." : "Set as Default"}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() => confirmDelete(a._id)}
                      className="bg-red-50 rounded-xl py-2 px-4 items-center"
                    >
                      <Ionicons name="trash-outline" size={16} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}

          <TouchableOpacity
            onPress={openAdd}
            className="border-2 border-dashed border-gray-300 rounded-2xl py-5 flex-row items-center justify-center gap-2"
          >
            <Ionicons name="add-circle-outline" size={20} color={AQUA} />
            <Text className="text-sm font-semibold text-aqua-600">
              Add New Address
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add address modal */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalOpen(false)}
      >
        <View className="flex-1 bg-white">
          <View className="px-5 pt-5 pb-3 flex-row items-center justify-between">
            <Text className="text-xl font-bold text-gray-900">New Address</Text>
            <TouchableOpacity
              onPress={() => setModalOpen(false)}
              className="w-9 h-9 bg-gray-100 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={18} color="#374151" />
            </TouchableOpacity>
          </View>

          <ScrollView className="flex-1 px-5">
            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">Type</Text>
              <View className="flex-row flex-wrap gap-2">
                {(Object.keys(TYPE_META) as AddressType[]).map((t) => {
                  const m = TYPE_META[t];
                  const active = type === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setType(t)}
                      className={`flex-row items-center gap-1.5 rounded-xl px-3 py-2 border-2 ${
                        active
                          ? "border-aqua-500 bg-aqua-50"
                          : "border-gray-200 bg-white"
                      }`}
                    >
                      <Ionicons name={m.icon} size={14} color={m.color} />
                      <Text
                        className={`text-xs font-semibold ${
                          active ? "text-aqua-600" : "text-gray-700"
                        }`}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View className="mt-5 gap-2">
              <Text className="text-xs text-gray-500 font-medium">Label</Text>
              <TextInput
                value={label}
                onChangeText={setLabel}
                placeholder="e.g. Hostel Room 204"
                placeholderTextColor="#9ca3af"
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800"
              />
            </View>

            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">
                Full Address
              </Text>
              <TextInput
                value={line}
                onChangeText={setLine}
                placeholder="House / flat / hostel, area, landmark, city"
                placeholderTextColor="#9ca3af"
                multiline
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 min-h-[80px]"
              />
            </View>
          </ScrollView>

          <View className="p-5 border-t border-gray-100">
            <TouchableOpacity
              disabled={saving}
              onPress={save}
              className={`rounded-2xl py-4 items-center ${
                saving ? "bg-aqua-300" : "bg-aqua-500"
              }`}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">
                  Save Address
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
