import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  Image,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { getWaterman, Waterman } from "../../api/watermen";
import { createOrder, PaymentMethod } from "../../api/orders";
import { addAddress, SavedAddress } from "../../api/auth";
import { useAuth } from "../../lib/auth-context";

interface CartItemInput {
  jarSize: number;
  quantity: number;
}

const DELIVERY_FEE = 0;

const ADDR_ICON: Record<
  SavedAddress["type"],
  React.ComponentProps<typeof Ionicons>["name"]
> = {
  home: "home",
  hostel: "school",
  office: "briefcase",
  other: "location",
};

export default function CheckoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    watermanId?: string;
    watermanName?: string;
    items?: string;
  }>();
  const { refreshUser, setLocalUser, user } = useAuth();

  const cart: CartItemInput[] = useMemo(() => {
    try {
      return params.items ? JSON.parse(params.items) : [];
    } catch {
      return [];
    }
  }, [params.items]);

  const fetcher = useCallback(
    () =>
      params.watermanId
        ? getWaterman(params.watermanId)
        : Promise.reject(new Error("Missing watermanId")),
    [params.watermanId]
  );
  const { data: waterman, loading } = useApi<Waterman>(fetcher, {
    enabled: !!params.watermanId,
  });

  // Make sure we always have the latest list of saved addresses
  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser])
  );

  const addresses = user?.addresses ?? [];
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null
  );
  const [paymentId, setPaymentId] = useState<PaymentMethod>("cod");
  const [placing, setPlacing] = useState(false);

  // Pre-select default (or first) address whenever addresses change.
  useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) ?? addresses[0];
      setSelectedAddressId(def._id);
    }
    // If the currently selected address is no longer present, reset.
    if (
      selectedAddressId &&
      !addresses.some((a) => a._id === selectedAddressId)
    ) {
      const def = addresses.find((a) => a.isDefault) ?? addresses[0];
      setSelectedAddressId(def?._id ?? null);
    }
  }, [addresses, selectedAddressId]);

  // Add-address modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newLine, setNewLine] = useState("");
  const [newType, setNewType] = useState<SavedAddress["type"]>("home");
  const [savingAddr, setSavingAddr] = useState(false);

  async function saveNewAddress() {
    if (!newLabel.trim() || !newLine.trim()) {
      Alert.alert("Required", "Please enter a label and full address.");
      return;
    }
    try {
      setSavingAddr(true);
      const updated = await addAddress({
        label: newLabel.trim(),
        line: newLine.trim(),
        type: newType,
        isDefault: addresses.length === 0,
      });
      await setLocalUser(updated);
      const justAdded = updated.addresses?.[updated.addresses.length - 1];
      if (justAdded) setSelectedAddressId(justAdded._id);
      setModalOpen(false);
      setNewLabel("");
      setNewLine("");
      setNewType("home");
    } catch (e: any) {
      Alert.alert(
        "Couldn't save",
        e?.response?.data?.error ?? "Try again."
      );
    } finally {
      setSavingAddr(false);
    }
  }

  const lineItems = useMemo(() => {
    if (!waterman?.items) return [];
    return cart.map((c) => {
      const cat = waterman.items!.find((i) => i.jarSize === c.jarSize);
      return {
        jarSize: c.jarSize,
        title: cat?.title ?? `${c.jarSize}L Jar`,
        price: cat?.price ?? 0,
        qty: c.quantity,
      };
    });
  }, [cart, waterman]);

  const subtotal = lineItems.reduce((s, i) => s + i.price * i.qty, 0);
  const total = subtotal + DELIVERY_FEE;
  const selectedAddress = addresses.find((a) => a._id === selectedAddressId);

  async function openUpiApp() {
    if (!waterman?.upiId) return;
    const payee = waterman.businessName || waterman.name || "Waterman";
    const url = `upi://pay?pa=${encodeURIComponent(
      waterman.upiId
    )}&pn=${encodeURIComponent(payee)}&am=${total}&cu=INR`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          "No UPI app found",
          "We couldn't open a UPI app on this device. Scan the QR or pay cash on delivery."
        );
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        "Couldn't open UPI app",
        "Please scan the QR or pay cash on delivery."
      );
    }
  }

  async function placeOrder() {
    if (!params.watermanId) return;
    if (!selectedAddress) {
      Alert.alert(
        "Address required",
        "Please add and select a delivery address before placing the order."
      );
      return;
    }
    if (cart.length === 0) {
      Alert.alert("Empty cart", "Add at least one item before checking out.");
      return;
    }

    const addressText = `${selectedAddress.label} — ${selectedAddress.line}`;

    try {
      setPlacing(true);
      const order = await createOrder({
        watermanId: params.watermanId,
        items: cart,
        address: addressText,
        paymentMethod: paymentId,
      });
      router.replace({
        pathname: "/(student)/order-detail",
        params: { id: order._id },
      });
    } catch (err: any) {
      Alert.alert(
        "Could not place order",
        err?.response?.data?.error ?? err?.message ?? "Something went wrong."
      );
    } finally {
      setPlacing(false);
    }
  }

  if (loading || !waterman) {
    return (
      <Screen>
        <ScreenHeader title="Checkout" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#3b82f6" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Checkout"
        subtitle={`Ordering from ${waterman.businessName || waterman.name || "Waterman"}`}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Delivery Address */}
        <View className="px-5 pt-4">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">
              Delivery Address
            </Text>
            <TouchableOpacity onPress={() => setModalOpen(true)}>
              <Text className="text-sm font-medium text-blue-500">
                + Add new
              </Text>
            </TouchableOpacity>
          </View>

          {addresses.length === 0 ? (
            <TouchableOpacity
              onPress={() => setModalOpen(true)}
              className="border-2 border-dashed border-gray-300 rounded-2xl p-5 items-center gap-2"
            >
              <Ionicons name="location-outline" size={24} color="#3b82f6" />
              <Text className="text-sm font-semibold text-blue-500">
                Add your first address
              </Text>
              <Text className="text-xs text-gray-400 text-center">
                We use this to find your jar and deliver fast.
              </Text>
            </TouchableOpacity>
          ) : (
            <View className="gap-2">
              {addresses.map((a) => {
                const active = a._id === selectedAddressId;
                return (
                  <TouchableOpacity
                    key={a._id}
                    onPress={() => setSelectedAddressId(a._id)}
                    className={`rounded-2xl p-4 flex-row items-center gap-3 border-2 ${
                      active
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-100 bg-gray-50"
                    }`}
                  >
                    <View className="w-10 h-10 bg-white rounded-xl items-center justify-center">
                      <Ionicons
                        name={ADDR_ICON[a.type] ?? "location"}
                        size={18}
                        color="#3b82f6"
                      />
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-semibold text-gray-900">
                          {a.label}
                        </Text>
                        {a.isDefault && (
                          <View className="bg-blue-100 rounded-full px-2 py-0.5">
                            <Text className="text-[10px] font-semibold text-blue-600">
                              Default
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text
                        className="text-xs text-gray-500 mt-0.5"
                        numberOfLines={2}
                      >
                        {a.line}
                      </Text>
                    </View>
                    {active && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color="#3b82f6"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Order summary */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Order Summary
          </Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-3">
            {lineItems.map((i) => (
              <View
                key={i.jarSize}
                className="flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-2">
                  <Text className="text-xs font-semibold text-blue-500 bg-blue-100 rounded-md px-2 py-0.5">
                    {i.qty}×
                  </Text>
                  <Text className="text-sm text-gray-800">{i.title}</Text>
                </View>
                <Text className="text-sm font-semibold text-gray-900">
                  ₹{i.price * i.qty}
                </Text>
              </View>
            ))}
            <View className="h-px bg-gray-200 my-1" />
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Subtotal</Text>
              <Text className="text-xs text-gray-700">₹{subtotal}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Delivery fee</Text>
              <Text className="text-xs font-semibold text-emerald-600">
                {DELIVERY_FEE > 0 ? `₹${DELIVERY_FEE}` : "Free"}
              </Text>
            </View>
            <View className="flex-row items-center justify-between pt-1 border-t border-gray-200">
              <Text className="text-sm font-bold text-gray-900">Total</Text>
              <Text className="text-base font-bold text-blue-500">₹{total}</Text>
            </View>
          </View>
        </View>

        {/* Payment */}
        <View className="px-5 mt-6 mb-32">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Payment Method
          </Text>
          <Text className="text-xs text-gray-500 mb-3">
            All options are settled on delivery. No prepayment required.
          </Text>
          <View className="gap-2">
            {(
              [
                {
                  id: "cod",
                  label: "Cash on Delivery",
                  sub: "Hand cash to the waterman",
                  icon: "cash-outline" as const,
                },
                {
                  id: "upi",
                  label: "UPI",
                  sub: "Pay via any UPI app at the door",
                  icon: "phone-portrait-outline" as const,
                },
                {
                  id: "qr",
                  label: "QR Scan",
                  sub: "Scan the waterman's QR code",
                  icon: "qr-code-outline" as const,
                },
              ] as { id: PaymentMethod; label: string; sub: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[]
            ).map((p) => (
              <TouchableOpacity
                key={p.id}
                onPress={() => setPaymentId(p.id)}
                className={`rounded-2xl p-4 flex-row items-center gap-3 border-2 ${
                  paymentId === p.id
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-100 bg-gray-50"
                }`}
              >
                <View className="w-10 h-10 bg-white rounded-xl items-center justify-center">
                  <Ionicons name={p.icon} size={18} color="#3b82f6" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-gray-900">
                    {p.label}
                  </Text>
                  <Text className="text-xs text-gray-500">{p.sub}</Text>
                </View>
                {paymentId === p.id && (
                  <Ionicons name="checkmark-circle" size={20} color="#3b82f6" />
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* Direct-pay details (manual, no gateway) */}
          {paymentId === "upi" &&
            (waterman.upiId ? (
              <View className="mt-3 bg-blue-50 border border-blue-100 rounded-2xl p-4">
                <Text className="text-xs font-medium text-gray-500">
                  Pay to UPI ID
                </Text>
                <Text
                  selectable
                  className="text-base font-bold text-gray-900 mt-1 mb-3"
                >
                  {waterman.upiId}
                </Text>
                <TouchableOpacity
                  onPress={openUpiApp}
                  className="bg-blue-500 rounded-xl py-3 flex-row items-center justify-center gap-2"
                >
                  <Ionicons name="open-outline" size={16} color="#fff" />
                  <Text className="text-white text-sm font-semibold">
                    Pay ₹{total} with UPI app
                  </Text>
                </TouchableOpacity>
                <Text className="text-[11px] text-gray-400 mt-2 text-center">
                  You can also settle on delivery.
                </Text>
              </View>
            ) : (
              <View className="mt-3 bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color="#d97706"
                />
                <Text className="text-xs text-amber-700 flex-1">
                  This waterman hasn&apos;t added a UPI ID yet. You can still
                  order and pay cash on delivery.
                </Text>
              </View>
            ))}

          {paymentId === "qr" &&
            (waterman.paymentQr ? (
              <View className="mt-3 bg-gray-50 border border-gray-100 rounded-2xl p-4 items-center">
                <Text className="text-xs font-medium text-gray-500 mb-3 self-start">
                  Scan to pay
                </Text>
                <View className="bg-white rounded-2xl p-3 border border-gray-200">
                  <Image
                    source={{ uri: waterman.paymentQr }}
                    style={{ width: 200, height: 200, borderRadius: 12 }}
                    resizeMode="contain"
                  />
                </View>
                {waterman.upiId ? (
                  <Text selectable className="text-xs text-gray-500 mt-3">
                    {waterman.upiId}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View className="mt-3 bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color="#d97706"
                />
                <Text className="text-xs text-amber-700 flex-1">
                  This waterman hasn&apos;t added a QR code yet. You can still
                  order and pay cash on delivery.
                </Text>
              </View>
            ))}
        </View>
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={placing || cart.length === 0 || !selectedAddress}
          onPress={placeOrder}
          className={`rounded-2xl px-5 py-4 flex-row items-center justify-between ${
            placing || cart.length === 0 || !selectedAddress
              ? "bg-blue-300"
              : "bg-blue-500"
          }`}
        >
          <Text className="text-white text-sm font-semibold">Pay ₹{total}</Text>
          <View className="flex-row items-center gap-1">
            <Text className="text-white text-sm font-bold">
              {placing ? "Placing..." : "Place Order"}
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#fff" />
          </View>
        </TouchableOpacity>
      </View>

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
                {(
                  ["home", "hostel", "office", "other"] as SavedAddress["type"][]
                ).map((t) => {
                  const active = newType === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setNewType(t)}
                      className={`rounded-xl px-3 py-2 border-2 ${
                        active
                          ? "border-blue-500 bg-blue-50"
                          : "border-gray-200 bg-white"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          active ? "text-blue-600" : "text-gray-700"
                        }`}
                      >
                        {t}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View className="mt-5 gap-2">
              <Text className="text-xs text-gray-500 font-medium">Label</Text>
              <TextInput
                value={newLabel}
                onChangeText={setNewLabel}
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
                value={newLine}
                onChangeText={setNewLine}
                placeholder="House / flat / hostel, area, landmark, city"
                placeholderTextColor="#9ca3af"
                multiline
                className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 min-h-[80px]"
              />
            </View>
          </ScrollView>

          <View className="p-5 border-t border-gray-100">
            <TouchableOpacity
              disabled={savingAddr}
              onPress={saveNewAddress}
              className={`rounded-2xl py-4 items-center ${
                savingAddr ? "bg-blue-300" : "bg-blue-500"
              }`}
            >
              {savingAddr ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">
                  Save & Use
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
