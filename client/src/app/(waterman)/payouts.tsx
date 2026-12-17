import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Input } from "../../components/ui/Input";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth-context";
import { getWaterman, updateMyPayment, Waterman } from "../../api/watermen";
import { pickImageBase64 } from "../../lib/avatar";

export default function PayoutsScreen() {
  const { user, setLocalUser } = useAuth();

  const fetcher = useCallback(
    () =>
      user?._id
        ? getWaterman(user._id)
        : Promise.reject(new Error("Not signed in")),
    [user?._id]
  );
  const { data, loading } = useApi<Waterman>(fetcher, { enabled: !!user?._id });

  const [upi, setUpi] = useState(user?.upiId ?? "");
  const [qr, setQr] = useState<string | null>(null);
  const [qrDirty, setQrDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Seed from the server response once it arrives.
  const hydrated = useRef(false);
  useEffect(() => {
    if (data && !hydrated.current) {
      hydrated.current = true;
      setUpi(data.upiId ?? "");
      setQr(data.paymentQr ?? null);
    }
  }, [data]);

  async function changeQr() {
    const res = await pickImageBase64();
    if (res.ok) {
      setQr(res.dataUri);
      setQrDirty(true);
    } else if (res.reason !== "canceled") {
      Alert.alert("Couldn't add QR", res.message);
    }
  }

  function removeQr() {
    setQr(null);
    setQrDirty(true);
  }

  async function save() {
    const trimmed = upi.trim();
    if (!trimmed && !qr) {
      Alert.alert(
        "Add a payment method",
        "Enter your UPI ID or upload a QR code so customers can pay you."
      );
      return;
    }
    if (trimmed && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
      Alert.alert("Invalid UPI ID", "Use the format name@bank, e.g. ramesh@okaxis.");
      return;
    }

    try {
      setSaving(true);
      const payload: { upiId?: string; paymentQr?: string | null } = {
        upiId: trimmed,
      };
      // Only ship the (large) QR image when it actually changed.
      if (qrDirty) payload.paymentQr = qr;

      const result = await updateMyPayment(payload);
      setQrDirty(false);
      if (user) await setLocalUser({ ...user, upiId: result.upiId ?? undefined });
      Alert.alert("Saved", "Customers will now see these details to pay you.");
    } catch (e: any) {
      Alert.alert(
        "Couldn't save",
        e?.response?.data?.error ?? "Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Payment Details" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* How it works */}
        <View className="bg-emerald-500 rounded-3xl p-5 mb-6">
          <View className="flex-row items-center gap-2 mb-1">
            <Ionicons name="wallet-outline" size={18} color="#d1fae5" />
            <Text className="text-emerald-100 text-sm font-semibold">
              Get paid directly
            </Text>
          </View>
          <Text className="text-white text-base font-bold leading-6">
            Customers pay you straight to your UPI — no gateway, no commission.
          </Text>
          <Text className="text-emerald-100 text-xs mt-2 leading-5">
            Add your UPI ID and QR code. Students will see them at checkout and
            pay on delivery.
          </Text>
        </View>

        {loading && !data ? (
          <View className="items-center justify-center py-10">
            <ActivityIndicator color="#10b981" />
          </View>
        ) : (
          <>
            {/* UPI ID */}
            <Text className="text-base font-bold text-gray-900 mb-3">
              Your UPI ID
            </Text>
            <Input
              placeholder="e.g. ramesh@okaxis"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={upi}
              onChangeText={setUpi}
            />
            <Text className="text-xs text-gray-400 mt-2 mb-6">
              This is the ID money is sent to when a customer pays by UPI.
            </Text>

            {/* QR code */}
            <Text className="text-base font-bold text-gray-900 mb-1">
              Payment QR Code
            </Text>
            <Text className="text-xs text-gray-400 mb-3">
              Upload the QR from your GPay / PhonePe / Paytm app.
            </Text>

            {qr ? (
              <View className="items-center">
                <View className="bg-white border border-gray-200 rounded-3xl p-4 shadow-sm">
                  <Image
                    source={{ uri: qr }}
                    style={{ width: 220, height: 220, borderRadius: 16 }}
                    resizeMode="contain"
                  />
                </View>
                <View className="flex-row gap-3 mt-4">
                  <TouchableOpacity
                    onPress={changeQr}
                    className="flex-row items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-full px-4 py-2"
                  >
                    <Ionicons name="image-outline" size={16} color="#059669" />
                    <Text className="text-sm font-semibold text-emerald-700">
                      Replace
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={removeQr}
                    className="flex-row items-center gap-1.5 bg-red-50 border border-red-200 rounded-full px-4 py-2"
                  >
                    <Ionicons name="trash-outline" size={16} color="#dc2626" />
                    <Text className="text-sm font-semibold text-red-600">
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                onPress={changeQr}
                className="border-2 border-dashed border-gray-300 rounded-3xl p-8 items-center gap-2"
              >
                <View className="w-14 h-14 bg-emerald-50 rounded-2xl items-center justify-center">
                  <Ionicons name="qr-code-outline" size={26} color="#10b981" />
                </View>
                <Text className="text-sm font-semibold text-emerald-600">
                  Upload QR code
                </Text>
                <Text className="text-xs text-gray-400 text-center">
                  A screenshot of your UPI QR works fine.
                </Text>
              </TouchableOpacity>
            )}

            {/* Save */}
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={saving}
              onPress={save}
              className={`rounded-2xl py-4 items-center justify-center flex-row gap-2 mt-8 ${
                saving ? "bg-emerald-300" : "bg-emerald-500"
              }`}
            >
              {saving && <ActivityIndicator color="#fff" />}
              <Text className="text-white text-base font-semibold">
                {saving ? "Saving..." : "Save Payment Details"}
              </Text>
            </TouchableOpacity>

            <View className="bg-amber-50 rounded-2xl p-4 mt-6 flex-row gap-2">
              <Ionicons
                name="information-circle-outline"
                size={18}
                color="#d97706"
              />
              <Text className="text-xs text-amber-700 flex-1 leading-5">
                AquaFlow does not hold your money. Every payment goes straight
                from the customer to your UPI account.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
