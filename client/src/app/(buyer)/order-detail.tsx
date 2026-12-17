import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { DeliveryBadge } from "../../components/ui/DeliveryBadge";
import { Avatar } from "../../components/ui/Avatar";
import { useApi } from "../../lib/useApi";
import { useOrderEvents, useSellerLocation, SellerLocation } from "../../lib/socket";
import { useReorder } from "../../lib/reorder";
import { LiveTrackingMap } from "../../components/tracking/LiveTrackingMap";
import {
  getOrder,
  Order,
  OrderStatus,
  paymentLabel,
  statusLabel,
  updateOrderStatus,
  TERMINAL_STATUSES,
  pointToCoords,
  Coords,
} from "../../api/orders";
import {
  createReview,
  getOrderReview,
  deleteReview,
  Review,
} from "../../api/reviews";
import { AQUA } from "../../lib/theme";
import { toastError } from "../../lib/toast";

const TIMELINE_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "pending", label: "Order Placed" },
  { key: "accepted", label: "Accepted by Seller" },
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
    intervalMs: 30000,
  });
  // Live status changes arrive over the socket; polling is a 30s safety net.
  useOrderEvents(refetch);

  // Live seller position while the delivery is on the way (out_for_delivery).
  const [sellerLive, setSellerLive] = useState<SellerLocation | null>(null);
  const trackingOrderId =
    order?.status === "out_for_delivery" ? orderId : undefined;
  useSellerLocation(trackingOrderId, setSellerLive);
  // Clear any stale position once the delivery is no longer in progress.
  useEffect(() => {
    if (order?.status !== "out_for_delivery") setSellerLive(null);
  }, [order?.status]);
  const sellerCoords: Coords | null = sellerLive
    ? { lat: sellerLive.lat, lng: sellerLive.lng }
    : null;
  const destCoords = pointToCoords(order?.buyer?.location);

  // Existing review (if the customer already rated this delivered order).
  const reviewFetcher = useCallback(
    () => (orderId ? getOrderReview(orderId) : Promise.resolve(null)),
    [orderId]
  );
  const { data: existingReview, refetch: refetchReview } =
    useApi<Review | null>(reviewFetcher, {
      enabled: !!orderId && order?.status === "delivered",
    });

  const { promptReorder, busyId } = useReorder();

  const [cancelling, setCancelling] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [starSel, setStarSel] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);

  async function submitReview() {
    if (!order) return;
    try {
      setSubmittingReview(true);
      await createReview({ orderId: order._id, rating: starSel, comment });
      setReviewModalOpen(false);
      setComment("");
      await Promise.all([refetchReview(), refetch()]);
    } catch (e: any) {
      toastError({
        title: "Couldn't submit review",
        message: e?.response?.data?.error ?? "Try again later.",
      });
    } finally {
      setSubmittingReview(false);
    }
  }

  function handleDeleteReview() {
    if (!existingReview) return;
    Alert.alert(
      "Delete review?",
      "This removes your rating. You can leave a new one afterward.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              setDeletingReview(true);
              await deleteReview(existingReview._id);
              await Promise.all([refetchReview(), refetch()]);
            } catch (e: any) {
              toastError({
                title: "Couldn't delete review",
                message: e?.response?.data?.error ?? "Try again later.",
              });
            } finally {
              setDeletingReview(false);
            }
          },
        },
      ]
    );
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
            toastError({
              title: "Couldn't cancel",
              message: e?.response?.data?.error ?? "Try again later.",
            });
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
          <ActivityIndicator color={AQUA} />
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
            <Text className="text-aqua-600 font-semibold">Go back</Text>
          </TouchableOpacity>
        </View>
      </Screen>
    );
  }

  const reachedIndex = TIMELINE_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "cancelled" || order.status === "declined";
  // Buyers can retract their review within 24h of posting (server enforces it).
  const canDeleteReview = existingReview
    ? Date.now() - new Date(existingReview.createdAt).getTime() <
      24 * 60 * 60 * 1000
    : false;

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
              : "bg-aqua-50 border border-aqua-100"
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
          <View className="flex-row mt-3">
            <DeliveryBadge order={order} />
          </View>
        </View>

        {/* Live tracking — only while the delivery is on the way */}
        {order.status === "out_for_delivery" && (
          <View className="px-5 mt-4">
            <Text className="text-base font-bold text-gray-900 mb-3">
              Live tracking
            </Text>
            <LiveTrackingMap
              seller={sellerCoords}
              destination={destCoords}
              updatedAt={sellerLive?.at ?? null}
              height={200}
            />
          </View>
        )}

        {/* Seller info */}
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center gap-3">
          {order.seller.avatar ? (
            <Avatar
              uri={order.seller.avatar}
              name={order.seller.businessName || order.seller.name}
              size={48}
              rounded={16}
            />
          ) : (
            <View className="w-12 h-12 bg-aqua-100 rounded-2xl items-center justify-center">
              <Text className="text-2xl">🚚</Text>
            </View>
          )}
          <View className="flex-1">
            <Text className="text-sm font-bold text-gray-900">
              {order.seller.businessName || order.seller.name || "Seller"}
            </Text>
            <View className="flex-row items-center gap-1 mt-0.5">
              <Ionicons name="star" size={11} color="#f59e0b" />
              <Text className="text-xs text-gray-500">
                {(order.seller.rating ?? 5).toFixed(1)} ·{" "}
                {(order.seller.reviewCount ?? 0) > 0
                  ? `${order.seller.reviewCount} review${
                      order.seller.reviewCount === 1 ? "" : "s"
                    }`
                  : `${order.seller.deliveryCount ?? 0} deliveries`}
              </Text>
            </View>
          </View>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: "/(buyer)/chat",
                  params: { id: order._id },
                })
              }
              className="w-10 h-10 bg-aqua-500 rounded-full items-center justify-center"
            >
              <Ionicons name="chatbubble-ellipses" size={16} color="#fff" />
            </TouchableOpacity>
            {order.seller.phone && (
              <TouchableOpacity
                onPress={() =>
                  Linking.openURL(`tel:${order.seller.phone}`).catch(() =>
                    toastError({
                      title: "Can't place call",
                      message: "No phone dialer is available on this device.",
                    })
                  )
                }
                className="w-10 h-10 bg-green-500 rounded-full items-center justify-center"
              >
                <Ionicons name="call" size={18} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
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
                          done ? "bg-aqua-500" : "bg-gray-200"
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
                            done ? "bg-aqua-500" : "bg-gray-200"
                          }`}
                        />
                      )}
                    </View>
                    <View className="flex-1 pb-5">
                      <Text
                        className={`text-sm font-semibold ${
                          done ? "text-gray-900" : "text-gray-400"
                        } ${isCurrent ? "text-aqua-600" : ""}`}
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
            <Ionicons name="location" size={18} color={AQUA} />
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
              <Text className="text-xs font-semibold text-aqua-600">
                {order.deliveryFee > 0 ? `₹${order.deliveryFee}` : "Free"}
              </Text>
            </View>
            <View className="h-px bg-gray-200" />
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-gray-900">Total</Text>
              <Text className="text-base font-bold text-aqua-600">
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
            {order.status === "delivered" && (
              <View className="flex-row items-center justify-between pt-2 border-t border-gray-200">
                <View className="flex-row items-center gap-1.5">
                  <Ionicons name="water-outline" size={13} color="#6b7280" />
                  <Text className="text-xs text-gray-500">
                    Empty jars returned
                  </Text>
                </View>
                <Text className="text-xs font-semibold text-gray-800">
                  {order.jarsReturned ?? 0}
                </Text>
              </View>
            )}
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

          {TERMINAL_STATUSES.includes(order.status) && (
            <TouchableOpacity
              disabled={busyId === order._id}
              onPress={() => promptReorder(order)}
              className={`mt-4 rounded-2xl py-3.5 flex-row items-center justify-center gap-2 ${
                busyId === order._id ? "bg-aqua-300" : "bg-aqua-500"
              }`}
            >
              {busyId === order._id ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="repeat" size={18} color="#fff" />
                  <Text className="text-white font-semibold text-sm">
                    Reorder
                  </Text>
                </>
              )}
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
                <View className="flex-row items-center justify-between mt-2">
                  <Text className="text-xs text-gray-400">
                    Thanks for rating your seller!
                  </Text>
                  {canDeleteReview && (
                    <TouchableOpacity
                      onPress={handleDeleteReview}
                      disabled={deletingReview}
                      className="flex-row items-center gap-1"
                    >
                      {deletingReview ? (
                        <ActivityIndicator size="small" color="#ef4444" />
                      ) : (
                        <Ionicons
                          name="trash-outline"
                          size={13}
                          color="#ef4444"
                        />
                      )}
                      <Text className="text-xs font-medium text-red-500">
                        {deletingReview ? "Deleting…" : "Delete"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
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
              {order.seller.businessName ||
                order.seller.name ||
                "the seller"}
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
                submittingReview ? "bg-aqua-300" : "bg-aqua-500"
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
