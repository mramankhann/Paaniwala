import { useState } from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
import { reorder, type Order } from "../api/orders";

// Shared "one-tap reorder" behaviour for the buyer's past orders. Offers two
// modes: instant ASAP re-place (reorder endpoint) or opening the checkout
// pre-filled with the old seller + items so the buyer can schedule it.
export function useReorder() {
  const router = useRouter();
  // Tracks which order is mid-reorder so callers can show a spinner.
  const [busyId, setBusyId] = useState<string | null>(null);

  function scheduleReorder(order: Order) {
    router.push({
      pathname: "/(buyer)/checkout",
      params: {
        sellerId: order.seller._id,
        sellerName: order.seller.businessName ?? order.seller.name ?? "",
        items: JSON.stringify(
          order.items.map((i) => ({
            jarSize: i.jarSize,
            quantity: i.quantity,
          }))
        ),
      },
    });
  }

  async function deliverNow(order: Order) {
    try {
      setBusyId(order._id);
      const created = await reorder(order._id);
      router.push({
        pathname: "/(buyer)/order-detail",
        params: { id: created._id },
      });
    } catch (e: any) {
      const msg =
        e?.response?.data?.error ?? "We couldn't place this order right now.";
      // If instant delivery isn't possible (seller offline etc.), nudge the
      // buyer toward scheduling instead.
      Alert.alert("Reorder failed", `${msg}\n\nWould you like to schedule it instead?`, [
        { text: "Not now", style: "cancel" },
        { text: "Schedule", onPress: () => scheduleReorder(order) },
      ]);
    } finally {
      setBusyId(null);
    }
  }

  function promptReorder(order: Order) {
    Alert.alert(
      "Reorder",
      "How would you like to receive this order again?",
      [
        { text: "Deliver now", onPress: () => deliverNow(order) },
        { text: "Schedule", onPress: () => scheduleReorder(order) },
        { text: "Cancel", style: "cancel" },
      ]
    );
  }

  return { promptReorder, busyId };
}
