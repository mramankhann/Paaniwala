import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import {
  getOrder,
  Order,
  OrderStatus,
  paymentLabel,
  statusLabel,
  updateOrderStatus,
} from "../../api/orders";
import { createReview, getOrderReview, Review } from "../../api/reviews";

const TIMELINE_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "pending", label: "Order Placed" },
  { key: "accepted", label: "Accepted by Waterman" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

function fmtTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function OrderDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const orderId = params.id;

  const fetcher = useCallback(
    () =>
      orderId
        ? getOrder(orderId)
        : Promise.reject(new Error("Missing order id")),
    [orderId]
  );

  const { data: order, loading, error, refetch } = useApi<Order>(fetcher, {
    enabled: !!orderId,
    intervalMs: 5000,
  });

  // Existing review (if the customer already rated this delivered order).
  const reviewFetcher = useCallback(
    () => (orderId ? getOrderReview(orderId) : Promise.resolve(null)),
    [orderId]
  );
  const { data: existingReview, refetch: refetchReview } =
    useApi<Review | null>(reviewFetcher, {
      enabled: !!orderId && order?.status === "delivered",
    });

  const [cancelling, setCancelling] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [starSel, setStarSel] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  async function submitReview() {
    if (!order) return;
    try {
      setSubmittingReview(true);
      await createReview({ orderId: order._id, rating: starSel, comment });
      setReviewModalOpen(false);
      setComment("");
      await Promise.all([refetchReview(), refetch()]);
    } catch (e: any) {
      Alert.alert(
        "Couldn't submit review",
        e?.response?.data?.error ?? "Try again later."
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  async function cancel() {
    if (!order) return;
    Alert.alert("Cancel order?", "This cannot be undone.", [
      { text: "Keep order", style: "cancel" },
      {
        text: "Cancel",
        style: "destructive",
        onPress: async () => {
          try {
            setCancelling(true);
            await updateOrderStatus(order._id, "cancelled");
            await refetch();
          } catch (e: any) {
            Alert.alert(
              "Couldn't cancel",
              e?.response?.data?.error ?? "Try again later."
            );
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  }

  if (loading && !order) {
    return (
      <Screen>
        <ScreenHeader title="Order" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#3b82f6" />
        </View>
      </Screen>
    );
  }

  if (error || !order) {
    return (
      <Screen>
        <ScreenHeader title="Order" />
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-sm text-red-500 text-center">
            Failed to load order
          </Text>
          <TouchableOpacity onPress={() => router.back()} className="mt-4">
            <Text className="text-blue-500 font-semibold">Go back</Text>
          </TouchableOpacity>
        </View>
      </Screen>
    );
  }

  const reachedIndex = TIMELINE_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "cancelled" || order.status === "declined";

  return (
    <Screen>
      <ScreenHeader
        title={`Order #${order._id.slice(-5).toUpperCase()}`}
        subtitle={statusLabel(order.status)}
      />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Status banner */}
        <View
          className={`mx-5 mt-4 rounded-3xl p-5 ${
            isCancelled
              ? "bg-red-50 border border-red-100"
              : order.status === "delivered"
              ? "bg-green-50 border border-green-100"
              : "bg-sky-50 border border-sky-100"
          }`}
        >
          <Text className="text-3xl">
            {isCancelled
              ? "❌"
              : order.status === "delivered"
              ? "✅"
              : order.status === "out_for_delivery"
              ? "🚚"
              : "💧"}
          </Text>
          <Text className="text-base font-bold text-gray-900 mt-2">
            {statusLabel(order.status)}
          </Text>
          <Text className="text-xs text-gray-500 mt-1">
            {isCancelled
              ? "Your order was not completed."
              : order.status === "delivered"
              ? "Enjoy your water!"
              : "We'll keep you posted in real-time."}
          </Text>
        </View>

        {/* Waterman info */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center gap-3">
          <View className="w-12 h-12 bg-blue-100 rounded-2xl items-center justify-center">
            <Text className="text-2xl">🚚</Text>
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-gray-900">
              {order.waterman.businessName || order.waterman.name || "Waterman"}
            </Text>
            <View className="flex-row items-center gap-1 mt-0.5">
              <Ionicons name="star" size={11} color="#f59e0b" />
              <Text className="text-xs text-gray-500">
                {(order.waterman.rating ?? 5).toFixed(1)} ·{" "}
                {(order.waterman.reviewCount ?? 0) > 0
                  ? `${order.waterman.reviewCount} review${
                      order.waterman.reviewCount === 1 ? "" : "s"
                    }`
                  : `${order.waterman.deliveryCount ?? 0} deliveries`}
              </Text>
            </View>
          </View>
          {order.waterman.phone && (
            <View className="w-10 h-10 bg-green-500 rounded-full items-center justify-center">
              <Ionicons name="call" size={18} color="#fff" />
            </View>
          )}
        </View>

        {/* Status timeline */}
        <View className="px-5 mt-6">
          <Text className="text-base font-bold text-gray-900 mb-3">Status</Text>
          <View className="bg-gray-50 rounded-2xl p-4">
            {isCancelled ? (
              <View className="flex-row gap-3 items-center">
                <View className="w-7 h-7 rounded-full bg-red-500 items-center justify-center">
                  <Ionicons name="close" size={14} color="#fff" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-gray-900">
                    {statusLabel(order.status)}
                  </Text>
                  <Text className="text-xs text-gray-400">
                    {fmtTime(order.timeline.at(-1)?.at)}
                  </Text>
                </View>
              </View>
            ) : (
              TIMELINE_STEPS.map((step, i) => {
                const done = i <= reachedIndex;
                const isCurrent = i === reachedIndex;
                const event = order.timeline.find((t) => t.status === step.key);
                return (
                  <View key={step.key} className="flex-row gap-3">
                    <View className="items-center">
                      <View
                        className={`w-7 h-7 rounded-full items-center justify-center ${
                          done ? "bg-blue-500" : "bg-gray-200"
                        }`}
                      >
                        {done ? (
                          <Ionicons name="checkmark" size={14} color="#fff" />
                        ) : (
                          <Text className="text-xs text-gray-400">{i + 1}</Text>
                        )}
                      </View>
                      {i < TIMELINE_STEPS.length - 1 && (
                        <View
                          className={`w-0.5 flex-1 my-1 ${
                            done ? "bg-blue-500" : "bg-gray-200"
                          }`}
                        />
                      )}
                    </View>
                    <View className="flex-1 pb-5">
                      <Text
                        className={`text-sm font-semibold ${
                          done ? "text-gray-900" : "text-gray-400"
                        } ${isCurrent ? "text-blue-600" : ""}`}
                      >
                        {step.label}
                      </Text>
                      <Text className="text-xs text-gray-400">
                        {event ? fmtTime(event.at) : isCurrent ? "Now" : "Pending"}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>

        {/* Address */}
        <View className="px-5 mt-2">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Delivery Address
          </Text>
          <View className="bg-gray-50 rounded-2xl p-4 flex-row items-center gap-3">
            <Ionicons name="location" size={18} color="#3b82f6" />
            <Text className="text-sm text-gray-700 flex-1">{order.address}</Text>
          </View>
        </View>

        {/* Order details */}
        <View className="px-5 mt-4 mb-8">
          <Text className="text-base font-bold text-gray-900 mb-3">
            Order Details
          </Text>
          <View className="bg-gray-50 rounded-2xl p-4 gap-3">
            {order.items.map((i) => (
              <View
                key={i.jarSize}
                className="flex-row items-center justify-between"
              >
                <Text className="text-sm text-gray-700">
                  {i.quantity}× {i.title}
                </Text>
                <Text className="text-sm font-semibold text-gray-900">
                  ₹{i.pricePerJar * i.quantity}
                </Text>
              </View>
            ))}
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Subtotal</Text>
              <Text className="text-xs text-gray-700">₹{order.subtotal}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-gray-500">Delivery fee</Text>
              <Text className="text-xs font-semibold text-emerald-600">
                {order.deliveryFee > 0 ? `₹${order.deliveryFee}` : "Free"}
              </Text>
            </View>
            <View className="h-px bg-gray-200" />
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-gray-900">Total</Text>
              <Text className="text-base font-bold text-blue-500">
                ₹{order.total}
              </Text>
            </View>
            <View className="flex-row items-center gap-1 mt-1">
              <Ionicons
                name={
                  order.paymentMethod === "upi"
                    ? "phone-portrait-outline"
                    : order.paymentMethod === "qr"
                    ? "qr-code-outline"
                    : "cash-outline"
                }
                size={12}
                color="#6b7280"
              />
              <Text className="text-xs text-gray-500">
                {paymentLabel(order.paymentMethod)} ·{" "}
                {order.paymentStatus === "paid" ? "Paid" : "Pay on delivery"}
              </Text>
            </View>
          </View>

          {order.status === "pending" && (
            <TouchableOpacity
              disabled={cancelling}
              onPress={cancel}
              className="mt-4 border border-red-200 rounded-2xl py-3 items-center"
            >
              <Text className="text-red-500 font-semibold text-sm">
                {cancelling ? "Cancelling..." : "Cancel Order"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Rate your delivery — delivered orders only */}
        {order.status === "delivered" && (
          <View className="px-5 mb-8">
            <Text className="text-base font-bold text-gray-900 mb-3">
              Your Review
            </Text>
            {existingReview ? (
              <View className="bg-gray-50 rounded-2xl p-4">
                <View className="flex-row items-center gap-1 mb-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Ionicons
                      key={n}
                      name={n <= existingReview.rating ? "star" : "star-outline"}
                      size={18}
                      color="#f59e0b"
                    />
                  ))}
                </View>
                {existingReview.comment ? (
                  <Text className="text-sm text-gray-700 leading-5">
                    {existingReview.comment}
                  </Text>
                ) : (
                  <Text className="text-sm text-gray-400 italic">
                    No comment added.
                  </Text>
                )}
                <Text className="text-xs text-gray-400 mt-2">
                  Thanks for rating your waterman!
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setStarSel(5);
                  setComment("");
                  setReviewModalOpen(true);
                }}
                className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-3">
                  <View className="w-10 h-10 bg-amber-100 rounded-xl items-center justify-center">
                    <Ionicons name="star" size={18} color="#f59e0b" />
                  </View>
                  <View>
                    <Text className="text-sm font-bold text-gray-900">
                      Rate your delivery
                    </Text>
                    <Text className="text-xs text-gray-500">
                      Tell others about your experience
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Rating modal */}
      <Modal
        visible={reviewModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReviewModalOpen(false)}
      >
        <View className="flex-1 bg-black/40 justify-end">
          <View className="bg-white rounded-t-3xl p-6">
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-lg font-bold text-gray-900">
                Rate your delivery
              </Text>
              <TouchableOpacity onPress={() => setReviewModalOpen(false)}>
                <Ionicons name="close" size={22} color="#9ca3af" />
              </TouchableOpacity>
            </View>
            <Text className="text-sm text-gray-500 mb-4">
              How was your experience with{" "}
              {order.waterman.businessName ||
                order.waterman.name ||
                "the waterman"}
              ?
            </Text>

            <View className="flex-row items-center justify-center gap-2 mb-5">
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => setStarSel(n)}>
                  <Ionicons
                    name={n <= starSel ? "star" : "star-outline"}
                    size={36}
                    color="#f59e0b"
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Add a comment (optional)"
              placeholderTextColor="#9ca3af"
              multiline
              maxLength={500}
              className="bg-gray-50 rounded-2xl p-4 text-sm text-gray-900 mb-4"
              style={{ minHeight: 90, textAlignVertical: "top" }}
            />

            <TouchableOpacity
              disabled={submittingReview}
              onPress={submitReview}
              className={`rounded-2xl py-4 items-center ${
                submittingReview ? "bg-blue-300" : "bg-blue-500"
              }`}
            >
              <Text className="text-white font-bold text-sm">
                {submittingReview ? "Submitting..." : "Submit Review"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
