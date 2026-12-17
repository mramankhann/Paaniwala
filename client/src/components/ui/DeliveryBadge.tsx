import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Order } from "../../api/orders";

// Small pill showing whether an order is ASAP or scheduled (with the slot
// label). Used on both buyer and seller order views.
export function DeliveryBadge({
  order,
  size = "md",
}: {
  order: Pick<Order, "deliveryType" | "scheduledSlot">;
  size?: "sm" | "md";
}) {
  const scheduled = order.deliveryType === "scheduled";
  const text = scheduled ? order.scheduledSlot?.label ?? "Scheduled" : "ASAP";
  const fg = scheduled ? "#7c3aed" : "#06b6d4";
  const bg = scheduled ? "bg-violet-100" : "bg-aqua-100";
  const iconSize = size === "sm" ? 10 : 12;

  return (
    <View
      className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${bg}`}
    >
      <Ionicons
        name={scheduled ? "calendar-outline" : "flash-outline"}
        size={iconSize}
        color={fg}
      />
      <Text
        className={`${size === "sm" ? "text-[10px]" : "text-xs"} font-semibold`}
        style={{ color: fg }}
      >
        {text}
      </Text>
    </View>
  );
}
