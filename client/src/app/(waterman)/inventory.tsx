import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import {
  listMyProducts,
  addProduct,
  addProducts,
  updateProduct,
  deleteProduct,
  WatermanProduct,
} from "../../api/watermen";

const STANDARD = [
  {
    jarSize: 20,
    title: "20L Water Jar",
    desc: "Standard purified drinking water",
    price: 30,
  },
  { jarSize: 10, title: "10L Water Jar", desc: "Compact for small families", price: 18 },
  { jarSize: 5, title: "5L Bottle", desc: "Easy to carry", price: 10 },
];

export default function InventoryScreen() {
  const { data, loading, error } = useApi<WatermanProduct[]>(listMyProducts);

  const [products, setProducts] = useState<WatermanProduct[]>([]);
  useEffect(() => {
    if (data) setProducts(data);
  }, [data]);

  const sorted = [...products].sort((a, b) => b.jarSize - a.jarSize);

  // ── Add / edit modal ──────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WatermanProduct | null>(null);
  const [fSize, setFSize] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fPrice, setFPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  function openAdd() {
    setEditing(null);
    setFSize("");
    setFTitle("");
    setFDesc("");
    setFPrice("");
    setModalOpen(true);
  }

  function openEdit(p: WatermanProduct) {
    setEditing(p);
    setFSize(String(p.jarSize));
    setFTitle(p.title);
    setFDesc(p.desc ?? "");
    setFPrice(String(p.price));
    setModalOpen(true);
  }

  async function saveModal() {
    const title = fTitle.trim();
    const price = Number(fPrice);

    if (!title) {
      Alert.alert("Name required", "Give this item a name, e.g. 20L Water Jar.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert("Invalid price", "Enter a price of 0 or more.");
      return;
    }

    try {
      setSaving(true);
      let next: WatermanProduct[];
      if (editing) {
        next = await updateProduct(editing.jarSize, {
          title,
          desc: fDesc.trim(),
          price,
        });
      } else {
        const size = parseInt(fSize, 10);
        if (!Number.isFinite(size) || size <= 0) {
          Alert.alert("Invalid size", "Enter the size in litres, e.g. 20.");
          setSaving(false);
          return;
        }
        if (products.some((p) => p.jarSize === size)) {
          Alert.alert(
            "Already added",
            `You already have a ${size}L item. Edit it instead.`
          );
          setSaving(false);
          return;
        }
        next = await addProduct({ jarSize: size, title, desc: fDesc.trim(), price });
      }
      setProducts(next);
      setModalOpen(false);
    } catch (e: any) {
      Alert.alert("Couldn't save", e?.response?.data?.error ?? "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: WatermanProduct) {
    try {
      const next = await updateProduct(p.jarSize, { active: !(p.active !== false) });
      setProducts(next);
    } catch (e: any) {
      Alert.alert("Couldn't update", e?.response?.data?.error ?? "Please try again.");
    }
  }

  function confirmDelete(p: WatermanProduct) {
    Alert.alert("Remove item", `Remove "${p.title}" from your list?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const next = await deleteProduct(p.jarSize);
            setProducts(next);
          } catch (e: any) {
            Alert.alert(
              "Couldn't remove",
              e?.response?.data?.error ?? "Please try again."
            );
          }
        },
      },
    ]);
  }

  async function seedStandard() {
    try {
      setSeeding(true);
      const next = await addProducts(STANDARD);
      setProducts(next);
    } catch (e: any) {
      Alert.alert("Couldn't add", e?.response?.data?.error ?? "Please try again.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Inventory & Pricing" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View className="bg-emerald-50 rounded-2xl p-4 flex-row gap-2 mb-4">
          <Ionicons name="information-circle-outline" size={18} color="#059669" />
          <Text className="text-xs text-emerald-700 flex-1 leading-5">
            Add the bottles & jars you sell with your own prices. Students see
            these — and what they cost — when they order from you.
          </Text>
        </View>

        {loading && !data ? (
          <View className="items-center justify-center py-16">
            <ActivityIndicator color="#10b981" />
          </View>
        ) : error ? (
          <View className="items-center justify-center py-16 gap-2">
            <Ionicons name="cloud-offline-outline" size={28} color="#9ca3af" />
            <Text className="text-sm text-gray-500">
              Couldn&apos;t load your items. Try again.
            </Text>
          </View>
        ) : sorted.length === 0 ? (
          <View className="items-center justify-center py-12 gap-3">
            <View className="w-16 h-16 bg-blue-50 rounded-3xl items-center justify-center">
              <Text className="text-3xl">💧</Text>
            </View>
            <Text className="text-base font-bold text-gray-900">
              No items yet
            </Text>
            <Text className="text-sm text-gray-500 text-center px-6">
              Add the bottles and jars you sell so students can order from you.
            </Text>
            <TouchableOpacity
              onPress={openAdd}
              className="bg-emerald-500 rounded-2xl px-6 py-3 flex-row items-center gap-2 mt-2"
            >
              <Ionicons name="add" size={18} color="#fff" />
              <Text className="text-white font-semibold">Add your first item</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={seeding}
              onPress={seedStandard}
              className="flex-row items-center gap-2 mt-1 py-2"
            >
              {seeding ? (
                <ActivityIndicator color="#10b981" size="small" />
              ) : (
                <Ionicons name="sparkles-outline" size={16} color="#10b981" />
              )}
              <Text className="text-sm font-semibold text-emerald-600">
                Use standard jars (20L · 10L · 5L)
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="gap-3">
            {sorted.map((p) => {
              const isActive = p.active !== false;
              return (
                <View
                  key={p.jarSize}
                  className={`bg-white border rounded-2xl p-4 gap-3 ${
                    isActive ? "border-gray-100" : "border-gray-100 opacity-60"
                  }`}
                >
                  <View className="flex-row items-start gap-3">
                    <View className="w-12 h-12 bg-blue-100 rounded-xl items-center justify-center">
                      <Text className="text-xl">💧</Text>
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-bold text-gray-900 flex-1">
                          {p.title}
                        </Text>
                        <Switch
                          value={isActive}
                          onValueChange={() => toggleActive(p)}
                          trackColor={{ true: "#10b981", false: "#d1d5db" }}
                          thumbColor="#fff"
                        />
                      </View>
                      {p.desc ? (
                        <Text className="text-xs text-gray-500 mt-0.5">
                          {p.desc}
                        </Text>
                      ) : null}
                      <View className="flex-row items-center gap-2 mt-1">
                        <View className="bg-gray-100 rounded-md px-2 py-0.5">
                          <Text className="text-[11px] font-semibold text-gray-600">
                            {p.jarSize}L
                          </Text>
                        </View>
                        {!isActive && (
                          <Text className="text-[11px] font-semibold text-gray-400">
                            Hidden from students
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  <View className="flex-row items-center gap-3 pt-2 border-t border-gray-100">
                    <View className="flex-1">
                      <Text className="text-xs text-gray-400">Price</Text>
                      <Text className="text-base font-bold text-emerald-600">
                        ₹{p.price}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => openEdit(p)}
                      className="bg-gray-100 rounded-xl px-4 py-2 flex-row items-center gap-1"
                    >
                      <Ionicons name="create-outline" size={15} color="#374151" />
                      <Text className="text-xs font-semibold text-gray-700">
                        Edit
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => confirmDelete(p)}
                      className="bg-red-50 rounded-xl px-3 py-2"
                    >
                      <Ionicons name="trash-outline" size={16} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            <TouchableOpacity
              onPress={openAdd}
              className="border-2 border-dashed border-gray-300 rounded-2xl py-5 flex-row items-center justify-center gap-2 mt-1"
            >
              <Ionicons name="add-circle-outline" size={20} color="#10b981" />
              <Text className="text-sm font-semibold text-emerald-600">
                Add New Item
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Add / edit modal */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalOpen(false)}
      >
        <View className="flex-1 bg-white">
          <View className="px-5 pt-5 pb-3 flex-row items-center justify-between">
            <Text className="text-xl font-bold text-gray-900">
              {editing ? "Edit Item" : "New Item"}
            </Text>
            <TouchableOpacity
              onPress={() => setModalOpen(false)}
              className="w-9 h-9 bg-gray-100 rounded-full items-center justify-center"
            >
              <Ionicons name="close" size={18} color="#374151" />
            </TouchableOpacity>
          </View>

          <ScrollView className="flex-1 px-5" keyboardShouldPersistTaps="handled">
            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">
                Size (litres)
              </Text>
              <TextInput
                value={fSize}
                onChangeText={setFSize}
                editable={!editing}
                placeholder="e.g. 20"
                placeholderTextColor="#9ca3af"
                keyboardType="number-pad"
                className={`border border-gray-200 rounded-xl px-4 py-3 text-sm ${
                  editing ? "bg-gray-100 text-gray-400" : "bg-gray-50 text-gray-800"
                }`}
              />
              {editing ? (
                <Text className="text-[11px] text-gray-400">
                  To change the size, remove this item and add a new one.
                </Text>
              ) : null}
            </View>

            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">Name</Text>
              <TextInput
                value={fTitle}
                onChangeText={setFTitle}
                placeholder="e.g. 20L Water Jar"
                placeholderTextColor="#9ca3af"
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800"
              />
            </View>

            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">
                Description (optional)
              </Text>
              <TextInput
                value={fDesc}
                onChangeText={setFDesc}
                placeholder="e.g. Standard purified drinking water"
                placeholderTextColor="#9ca3af"
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800"
              />
            </View>

            <View className="mt-4 gap-2">
              <Text className="text-xs text-gray-500 font-medium">Price (₹)</Text>
              <TextInput
                value={fPrice}
                onChangeText={setFPrice}
                placeholder="e.g. 30"
                placeholderTextColor="#9ca3af"
                keyboardType="number-pad"
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800"
              />
            </View>
          </ScrollView>

          <View className="p-5 border-t border-gray-100">
            <TouchableOpacity
              disabled={saving}
              onPress={saveModal}
              className={`rounded-2xl py-4 items-center flex-row justify-center gap-2 ${
                saving ? "bg-emerald-300" : "bg-emerald-500"
              }`}
            >
              {saving && <ActivityIndicator color="#fff" />}
              <Text className="text-white font-semibold text-base">
                {editing ? "Save Changes" : "Add Item"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
