import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { getSeller, Seller } from "../../api/sellers";
import { createOrder, PaymentMethod, DeliveryType } from "../../api/orders";
import { addAddress, SavedAddress } from "../../api/auth";
import { useAuth } from "../../lib/auth-context";
import { AQUA } from "../../lib/theme";
import { groupSlotsByDay, formatSlotTime, slotFits } from "../../lib/slots";
import { toastError } from "../../lib/toast";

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
    sellerId?: string;
    sellerName?: string;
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
      params.sellerId
        ? getSeller(params.sellerId)
        : Promise.reject(new Error("Missing sellerId")),
    [params.sellerId]
  );
  const { data: seller, loading } = useApi<Seller>(fetcher, {
    enabled: !!params.sellerId,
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

  // Delivery timing: "asap" (needs seller online) or a chosen scheduled slot.
  const [deliveryType, setDeliveryType] = useState<DeliveryType>("asap");
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [selectedSlotStart, setSelectedSlotStart] = useState<string | null>(
    null
  );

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

  // When the seller has scheduling on, ASAP is disabled — default straight to
  // scheduled. Also kicks in when the seller is offline but taking slots.
  useEffect(() => {
    if (!seller) return;
    const schedulingOn = !!seller.availability?.schedulingEnabled;
    const canSched =
      schedulingOn && (seller.slots?.length ?? 0) > 0;
    if (schedulingOn || (seller.isOnline === false && canSched)) {
      setDeliveryType("scheduled");
    }
  }, [seller]);

  // Add-address modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newLine, setNewLine] = useState("");
  const [newType, setNewType] = useState<SavedAddress["type"]>("home");
  const [savingAddr, setSavingAddr] = useState(false);

  async function saveNewAddress() {
    if (!newLabel.trim() || !newLine.trim()) {
      toastError({
        title: "Required",
        message: "Please enter a label and full address.",
      });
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
      toastError({
        title: "Couldn't save",
        message: e?.response?.data?.error ?? "Try again.",
      });
    } finally {
      setSavingAddr(false);
    }
  }

  const lineItems = useMemo(() => {
    if (!seller?.items) return [];
    return cart.map((c) => {
      const cat = seller.items!.find((i) => i.jarSize === c.jarSize);
      return {
        jarSize: c.jarSize,
        title: cat?.title ?? `${c.jarSize}L Jar`,
        price: cat?.price ?? 0,
        qty: c.quantity,
      };
    });
  }, [cart, seller]);

  const subtotal = lineItems.reduce((s, i) => s + i.price * i.qty, 0);
  const total = subtotal + DELIVERY_FEE;
  const selectedAddress = addresses.find((a) => a._id === selectedAddressId);
  const pendingJars = seller?.pendingJars ?? 0;
  const jarWord = `empty jar${pendingJars > 1 ? "s" : ""}`;
  const sellerLabel =
    seller?.businessName || seller?.name || params.sellerName || "this seller";

  // Delivery-timing options derived from the seller (safe before load).
  const slots = seller?.slots ?? [];
  const sellerOnline = seller?.isOnline !== false;
  const schedulingOn = !!seller?.availability?.schedulingEnabled;
  const cartJars = cart.reduce((s, c) => s + c.quantity, 0);
  // ASAP is only offered when the seller is online AND has scheduling off.
  const canAsap = sellerOnline && !schedulingOn;
  const canSchedule = schedulingOn && slots.length > 0;
  const selectedSlot = slots.find((s) => s.start === selectedSlotStart) ?? null;
  const selectedFits = selectedSlot ? slotFits(selectedSlot, cartJars) : false;
  const deliveryValid =
    deliveryType === "asap" ? canAsap : selectedFits;

  const nextFitSlot = useMemo(() => {
    if (!selectedSlot || selectedFits) return null;
    return (
      slots.find(
        (s) =>
          new Date(s.start).getTime() > new Date(selectedSlot.start).getTime() &&
          slotFits(s, cartJars)
      ) ??
      slots.find((s) => slotFits(s, cartJars)) ??
      null
    );
  }, [slots, selectedSlot, selectedFits, cartJars]);

  // Group the flat slot list into calendar days for the date -> time picker.
  const slotDays = useMemo(
    () => groupSlotsByDay(slots, new Date(), cartJars),
    [slots, cartJars]
  );
  const selectedDay =
    slotDays.find((d) => d.key === selectedDayKey) ?? null;
  const daySlots = selectedDay?.slots ?? [];

  // Keep the selected day valid and pre-select the first bookable day whenever
  // the slot list changes (or the buyer first enters the scheduled flow).
  useEffect(() => {
    if (slotDays.length === 0) {
      if (selectedDayKey !== null) setSelectedDayKey(null);
      return;
    }
    if (!slotDays.some((d) => d.key === selectedDayKey)) {
      const firstOpen = slotDays.find((d) => d.hasOpen) ?? slotDays[0];
      setSelectedDayKey(firstOpen.key);
    }
  }, [slotDays, selectedDayKey]);

  // Drop a slot selection that no longer belongs to the visible day, or that
  // can no longer fit the current cart size.
  useEffect(() => {
    if (
      selectedSlotStart &&
      !daySlots.some(
        (s) => s.start === selectedSlotStart && slotFits(s, cartJars)
      )
    ) {
      // Keep selection if it's just on another day; only clear when missing
      // from this day OR when the selected slot itself no longer fits.
      const stillThere = daySlots.some((s) => s.start === selectedSlotStart);
      if (!stillThere) setSelectedSlotStart(null);
    }
  }, [daySlots, selectedSlotStart, cartJars]);

  function placeOrder() {
    if (!params.sellerId) return;
    if (!selectedAddress) {
      toastError({
        title: "Address required",
        message: "Please add and select a delivery address before placing the order.",
      });
      return;
    }
    if (cart.length === 0) {
      toastError({
        title: "Empty cart",
        message: "Add at least one item before checking out.",
      });
      return;
    }
    if (deliveryType === "asap" && !canAsap) {
      toastError({
        title: schedulingOn ? "Pick a slot" : "Seller offline",
        message: schedulingOn
          ? "This seller only accepts scheduled deliveries. Please pick a delivery time."
          : "This seller is offline right now. Pick a scheduled delivery slot instead.",
      });
      return;
    }
    if (deliveryType === "scheduled" && !selectedFits) {
      toastError({
        title: "Pick a slot",
        message: nextFitSlot
          ? `That window can't fit ${cartJars} jar${cartJars === 1 ? "" : "s"}. Next available: ${nextFitSlot.label}.`
          : "Please choose an available delivery time slot that fits your order.",
      });
      return;
    }

    // Buyers who still hold empties get one nudge before reordering, so the
    // jars come back with this delivery instead of piling up.
    if (pendingJars > 0) {
      Alert.alert(
        `You have ${pendingJars} ${jarWord} to return`,
        `These are from your earlier orders with ${sellerLabel}. Keep them ready to hand over when this delivery arrives.`,
        [
          { text: "Not now", style: "cancel" },
          { text: "Place order", onPress: submitOrder },
        ]
      );
      return;
    }

    submitOrder();
  }

  async function submitOrder() {
    if (!params.sellerId || !selectedAddress) return;

    const addressText = `${selectedAddress.label} — ${selectedAddress.line}`;

    try {
      setPlacing(true);
      const order = await createOrder({
        sellerId: params.sellerId,
        items: cart,
        address: addressText,
        paymentMethod: paymentId,
        deliveryType,
        ...(deliveryType === "scheduled" && selectedSlot
          ? { slot: { start: selectedSlot.start, end: selectedSlot.end } }
          : {}),
      });
      router.replace({
        pathname: "/(buyer)/order-detail",
        params: { id: order._id },
      });
    } catch (err: any) {
      toastError({
        title: "Could not place order",
        message: err?.response?.data?.error ?? err?.message ?? "Something went wrong.",
      });
    } finally {
      setPlacing(false);
    }
  }

  if (loading || !seller) {
    return (
      <Screen>
        <ScreenHeader title="Checkout" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={AQUA} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Checkout"
        subtitle={`Ordering from ${seller.businessName || seller.name || "Seller"}`}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {pendingJars > 0 && (
          <View className="mx-5 mt-4 bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row gap-3">
            <View className="w-10 h-10 rounded-xl bg-amber-100 items-center justify-center">
              <Ionicons name="cube-outline" size={18} color="#b45309" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-amber-900">
                {pendingJars} {jarWord} to return
              </Text>
              <Text className="text-xs text-amber-700 mt-0.5 leading-4">
                Still pending from your earlier orders with {sellerLabel}. Keep
                ready and hand back when this delivery arrives.
              </Text>
            </View>
          </View>
        )}

        {/* Delivery Address */}
        <View className="px-5 pt-4">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-gray-900">
              Delivery Address
            </Text>
            <TouchableOpacity onPress={() => setModalOpen(true)}>
              <Text className="text-sm font-medium text-aqua-600">
                + Add new
              </Text>
            </TouchableOpacity>
          </View>

          {addresses.length === 0 ? (
            <TouchableOpacity
              onPress={() => setModalOpen(true)}
              className="border-2 border-dashed border-gray-300 rounded-2xl p-5 items-center gap-2"
            >
              <Ionicons name="location-outline" size={24} color={AQUA} />
              <Text className="text-sm font-semibold text-aqua-600">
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
                        ? "border-aqua-500 bg-aqua-50"
                        : "border-gray-100 bg-gray-50"
                    }`}
                  >
                    <View className="w-10 h-10 bg-white rounded-xl items-center justify-center">
                      <Ionicons
                        name={ADDR_ICON[a.type] ?? "location"}
                        size={18}
                        color={AQUA}
                      />
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-semibold text-gray-900">
                          {a.label}
                        </Text>
                        {a.isDefault && (
                          <View className="bg-aqua-100 rounded-full px-2 py-0.5">
                            <Text className="text-[10px] font-semibold text-aqua-600">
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
                        color={AQUA}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Delivery Time */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Delivery Time
          </Text>

          {/* Mode: ASAP vs Schedule */}
          <View className="flex-row bg-gray-100 rounded-2xl p-1">
            <TouchableOpacity
              disabled={!canAsap}
              onPress={() => setDeliveryType("asap")}
              className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl ${
                deliveryType === "asap" ? "bg-white" : ""
              } ${!canAsap ? "opacity-40" : ""}`}
            >
              <Ionicons
                name="flash"
                size={15}
                color={deliveryType === "asap" ? AQUA : "#9ca3af"}
              />
              <Text
                className={`text-sm font-semibold ${
                  deliveryType === "asap" ? "text-aqua-600" : "text-gray-500"
                }`}
              >
                ASAP
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={!canSchedule}
              onPress={() => setDeliveryType("scheduled")}
              className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl ${
                deliveryType === "scheduled" ? "bg-white" : ""
              } ${!canSchedule ? "opacity-40" : ""}`}
            >
              <Ionicons
                name="calendar"
                size={15}
                color={deliveryType === "scheduled" ? AQUA : "#9ca3af"}
              />
              <Text
                className={`text-sm font-semibold ${
                  deliveryType === "scheduled" ? "text-aqua-600" : "text-gray-500"
                }`}
              >
                Schedule
              </Text>
            </TouchableOpacity>
          </View>

          {/* ASAP explainer / scheduling-only note */}
          {schedulingOn && !canAsap && (
            <View className="mt-3 flex-row items-center gap-2 px-1">
              <Ionicons name="calendar-outline" size={16} color={AQUA} />
              <Text className="text-xs flex-1 text-gray-500">
                This seller only takes scheduled deliveries — pick a time window
                below.
              </Text>
            </View>
          )}
          {deliveryType === "asap" && canAsap && (
            <View className="mt-3 flex-row items-center gap-2 px-1">
              <Ionicons name="flash-outline" size={16} color={AQUA} />
              <Text className="text-xs flex-1 text-gray-500">
                Delivered as soon as the seller can reach you.
              </Text>
            </View>
          )}

          {/* Scheduled: pick a day, then a time */}
          {deliveryType === "scheduled" && canSchedule && (
            <View className="mt-4">
              <Text className="text-xs font-semibold text-gray-500 mb-2">
                Choose a day
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingRight: 4 }}
              >
                {slotDays.map((d) => {
                  const active = d.key === selectedDayKey;
                  return (
                    <TouchableOpacity
                      key={d.key}
                      disabled={!d.hasOpen}
                      onPress={() => setSelectedDayKey(d.key)}
                      className={`items-center rounded-2xl px-4 py-2.5 border-2 ${
                        active
                          ? "border-aqua-500 bg-aqua-50"
                          : "border-gray-200 bg-white"
                      } ${!d.hasOpen ? "opacity-40" : ""}`}
                    >
                      <Text
                        className={`text-sm font-bold ${
                          active ? "text-aqua-600" : "text-gray-800"
                        }`}
                      >
                        {d.title}
                      </Text>
                      <Text
                        className={`text-[11px] ${
                          active ? "text-aqua-500" : "text-gray-400"
                        }`}
                      >
                        {d.subtitle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text className="text-xs font-semibold text-gray-500 mt-4 mb-2">
                Choose a time
              </Text>
              {daySlots.length === 0 ? (
                <Text className="text-xs text-gray-400">
                  No time slots for this day.
                </Text>
              ) : (
                <View className="flex-row flex-wrap gap-2">
                  {daySlots.map((s) => {
                    const active = selectedSlotStart === s.start;
                    const fits = slotFits(s, cartJars);
                    const leftLabel =
                      s.remaining == null
                        ? ""
                        : s.remaining <= 0
                        ? " · Full"
                        : ` · ${s.remaining} left`;
                    return (
                      <TouchableOpacity
                        key={s.start}
                        disabled={!fits}
                        onPress={() => {
                          setDeliveryType("scheduled");
                          setSelectedSlotStart(s.start);
                        }}
                        className={`rounded-xl px-3.5 py-2.5 border-2 ${
                          active
                            ? "border-aqua-500 bg-aqua-50"
                            : "border-gray-200 bg-white"
                        } ${!fits ? "opacity-40" : ""}`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? "text-aqua-600" : "text-gray-700"
                          }`}
                        >
                          {formatSlotTime(s)}
                          {leftLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {selectedSlot && selectedFits && (
                <View className="mt-4 flex-row items-center gap-2 bg-aqua-50 rounded-2xl px-4 py-3">
                  <Ionicons name="checkmark-circle" size={18} color={AQUA} />
                  <Text className="text-sm font-semibold text-aqua-700 flex-1">
                    {selectedSlot.label}
                  </Text>
                </View>
              )}

              {selectedSlot && !selectedFits && (
                <View className="mt-4 bg-amber-50 rounded-2xl px-4 py-3 flex-row gap-2">
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color="#d97706"
                  />
                  <Text className="text-xs text-amber-700 flex-1">
                    {nextFitSlot
                      ? `This window can't fit ${cartJars} jar${
                          cartJars === 1 ? "" : "s"
                        }. Next available: ${nextFitSlot.label}.`
                      : `No open window can fit ${cartJars} jar${
                          cartJars === 1 ? "" : "s"
                        }. Reduce your order or try later.`}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Scheduling on but no slots right now */}
          {schedulingOn && !canSchedule && (
            <View className="mt-3 bg-amber-50 rounded-2xl p-4 flex-row gap-2">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color="#d97706"
              />
              <Text className="text-xs text-amber-700 flex-1">
                This seller only takes scheduled orders — no slots open right
                now. Please try again later.
              </Text>
            </View>
          )}

          {/* Neither ASAP nor scheduling available */}
          {!canAsap && !canSchedule && !schedulingOn && (
            <View className="mt-3 bg-amber-50 rounded-2xl p-4 flex-row gap-2">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color="#d97706"
              />
              <Text className="text-xs text-amber-700 flex-1">
                This seller is offline and isn&apos;t taking scheduled orders
                right now. Please try again later.
              </Text>
            </View>
          )}
        </View>

        {/* Order summary — updates live with cart, slot, and remaining capacity */}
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
                  <Text className="text-xs font-semibold text-aqua-600 bg-aqua-100 rounded-md px-2 py-0.5">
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
              <Text className="text-xs text-gray-500">Jars in this order</Text>
              <Text className="text-xs font-semibold text-gray-700">
                {cartJars}
              </Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Subtotal</Text>
              <Text className="text-xs text-gray-700">₹{subtotal}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Delivery fee</Text>
              <Text className="text-xs font-semibold text-aqua-600">
                {DELIVERY_FEE > 0 ? `₹${DELIVERY_FEE}` : "Free"}
              </Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Delivery time</Text>
              <Text
                className={`text-xs font-semibold flex-1 text-right ml-3 ${
                  deliveryType === "scheduled" && !selectedSlot
                    ? "text-amber-700"
                    : deliveryType === "scheduled" && selectedSlot && !selectedFits
                    ? "text-amber-700"
                    : "text-gray-700"
                }`}
                numberOfLines={2}
              >
                {deliveryType === "asap"
                  ? "ASAP"
                  : selectedSlot && selectedFits
                  ? selectedSlot.label
                  : selectedSlot && !selectedFits
                  ? nextFitSlot
                    ? `Won't fit — try ${nextFitSlot.label}`
                    : "Won't fit this window"
                  : "Pick a time slot"}
              </Text>
            </View>
            {deliveryType === "scheduled" &&
              selectedSlot &&
              selectedFits &&
              selectedSlot.remaining != null && (
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs text-gray-500">
                    Slot capacity after order
                  </Text>
                  <Text className="text-xs font-semibold text-aqua-700">
                    {Math.max(0, selectedSlot.remaining - cartJars)} jar
                    {Math.max(0, selectedSlot.remaining - cartJars) === 1
                      ? ""
                      : "s"}{" "}
                    left
                  </Text>
                </View>
              )}
            <View className="flex-row items-center justify-between pt-1 border-t border-gray-200">
              <Text className="text-sm font-bold text-gray-900">Total</Text>
              <Text className="text-base font-bold text-aqua-600">₹{total}</Text>
            </View>
          </View>
        </View>

        {/* Payment */}
        <View className="px-5 mt-6 mb-32">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Payment Method
          </Text>
          <Text className="text-xs text-gray-500 mb-3">
            Pay cash when your order arrives. No prepayment required.
          </Text>
          <View className="gap-2">
            {(
              [
                {
                  id: "cod",
                  label: "Cash on Delivery",
                  sub: "Hand cash to the seller",
                  icon: "cash-outline" as const,
                },
              ] as { id: PaymentMethod; label: string; sub: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[]
            ).map((p) => (
              <TouchableOpacity
                key={p.id}
                onPress={() => setPaymentId(p.id)}
                className={`rounded-2xl p-4 flex-row items-center gap-3 border-2 ${
                  paymentId === p.id
                    ? "border-aqua-500 bg-aqua-50"
                    : "border-gray-100 bg-gray-50"
                }`}
              >
                <View className="w-10 h-10 bg-white rounded-xl items-center justify-center">
                  <Ionicons name={p.icon} size={18} color={AQUA} />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-gray-900">
                    {p.label}
                  </Text>
                  <Text className="text-xs text-gray-500">{p.sub}</Text>
                </View>
                {paymentId === p.id && (
                  <Ionicons name="checkmark-circle" size={20} color={AQUA} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4">
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={
            placing || cart.length === 0 || !selectedAddress || !deliveryValid
          }
          onPress={placeOrder}
          className={`rounded-2xl px-5 py-4 flex-row items-center justify-between ${
            placing || cart.length === 0 || !selectedAddress || !deliveryValid
              ? "bg-aqua-300"
              : "bg-aqua-500"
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
                          ? "border-aqua-500 bg-aqua-50"
                          : "border-gray-200 bg-white"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          active ? "text-aqua-600" : "text-gray-700"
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
                savingAddr ? "bg-aqua-300" : "bg-aqua-500"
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
