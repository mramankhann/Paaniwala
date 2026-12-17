import { View, Text } from "react-native";
import {
  StockStatus,
  stockStatusLabel,
} from "../../api/sellers";

const STYLES: Record<
  Exclude<StockStatus, "untracked">,
  { wrap: string; text: string }
> = {
  out: { wrap: "bg-red-100", text: "text-red-600" },
  low: { wrap: "bg-amber-100", text: "text-amber-700" },
  medium: { wrap: "bg-orange-50", text: "text-orange-700" },
  ok: { wrap: "bg-emerald-50", text: "text-emerald-700" },
};

/** Compact stock status chip for inventory + buyer catalog. */
export function StockBadge({
  status,
  stock,
  /** Buyer-facing copy: "Only N left" instead of "Low · N left". */
  buyer = false,
}: {
  status: StockStatus;
  stock?: number | null;
  buyer?: boolean;
}) {
  if (status === "untracked") return null;

  let label = stockStatusLabel(status, stock);
  if (buyer) {
    if (status === "out") label = "Out of stock";
    else if (status === "low") label = `Only ${stock ?? 0} left`;
    else if (status === "medium") label = `Selling fast · ${stock ?? 0} left`;
    else label = "In stock";
  }

  const style = STYLES[status];
  return (
    <View className={`rounded-md px-2 py-0.5 ${style.wrap}`}>
      <Text className={`text-[11px] font-semibold ${style.text}`}>{label}</Text>
    </View>
  );
}
