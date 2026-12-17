import { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth-context";
import { createStatementPdf } from "../../lib/statementPdf";
import { getStatement, StatementDetail } from "../../api/sellers";
import { toastError } from "../../lib/toast";
import * as Sharing from "expo-sharing";

// Indian digit grouping (e.g. 12,34,567) without relying on Intl, which is
// unreliable on Hermes/Android.
function inr(n: number) {
  const s = Math.round(n).toString();
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  if (digits.length <= 3) return (neg ? "-" : "") + digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + "," + last3;
}

function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
  });
}

function orderRef(id: string) {
  return `#${id.slice(-5).toUpperCase()}`;
}

export default function StatementScreen() {
  const params = useLocalSearchParams<{ period?: string }>();
  const period = params.period ?? "";
  const { user } = useAuth();
  const [exporting, setExporting] = useState(false);

  const fetcher = useCallback(() => getStatement(period), [period]);
  const { data, loading, refetch } = useApi<StatementDetail>(fetcher, {
    enabled: !!period,
  });

  useFocusEffect(
    useCallback(() => {
      if (period) refetch();
    }, [period, refetch])
  );

  const orders = data?.orders ?? [];

  async function downloadPdf() {
    if (!data || exporting) return;
    try {
      setExporting(true);
      const meta = {
        businessName: user?.businessName,
        sellerName: user?.name,
      };
      const uri = await createStatementPdf(data, meta);
      // Stop spinner before the share sheet — shareAsync waits until dismissed.
      setExporting(false);
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is not available on this device");
      }
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: `Paani Wala ${data.label} statement`,
        UTI: "com.adobe.pdf",
      });
    } catch (e: any) {
      const detail =
        typeof e?.message === "string" && e.message
          ? e.message
          : "Something went wrong while preparing your statement.";
      toastError({ title: "Could not create PDF", message: detail });
      setExporting(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title={data?.label ?? "Statement"}
        subtitle="Settlement report"
        right={
          data ? (
            <TouchableOpacity
              onPress={downloadPdf}
              disabled={exporting}
              className="w-10 h-10 rounded-full bg-aqua-50 items-center justify-center"
            >
              {exporting ? (
                <ActivityIndicator size="small" color="#06b6d4" />
              ) : (
                <Ionicons name="download-outline" size={18} color="#06b6d4" />
              )}
            </TouchableOpacity>
          ) : undefined
        }
      />

      {loading && !data ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#06b6d4" />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          className="flex-1"
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={refetch} />
          }
        >
          {/* Totals */}
          <View className="mx-5 mt-4 bg-aqua-500 rounded-3xl p-6">
            <Text className="text-aqua-100 text-sm font-medium">
              Total collected (cash)
            </Text>
            <Text className="text-white text-4xl font-bold mt-2">
              ₹{inr(data?.earnings ?? 0)}
            </Text>
            <View className="flex-row gap-2 mt-4">
              <View className="bg-white/15 rounded-xl px-3 py-1.5 flex-row items-center gap-1">
                <Ionicons name="bicycle" size={12} color="#a7f3d0" />
                <Text className="text-aqua-100 text-xs">
                  {data?.deliveries ?? 0} deliveries
                </Text>
              </View>
            </View>
          </View>

          {data && (
            <View className="px-5 mt-4">
              <TouchableOpacity
                onPress={downloadPdf}
                disabled={exporting}
                className="bg-white border border-aqua-500 rounded-2xl p-4 flex-row items-center justify-center gap-2"
              >
                {exporting ? (
                  <ActivityIndicator size="small" color="#06b6d4" />
                ) : (
                  <Ionicons name="document-text-outline" size={16} color="#06b6d4" />
                )}
                <Text className="text-sm font-semibold text-aqua-600">
                  {exporting ? "Preparing PDF…" : "Download PDF statement"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Order lines */}
          <View className="px-5 mt-6 mb-10">
            <Text className="text-base font-bold text-gray-900 mb-3">
              Deliveries
            </Text>
            {orders.length === 0 ? (
              <View className="bg-gray-50 rounded-2xl p-8 items-center">
                <Text className="text-3xl mb-2">📭</Text>
                <Text className="text-sm text-gray-500 font-medium">
                  No deliveries this month
                </Text>
              </View>
            ) : (
              <View className="bg-gray-50 rounded-2xl overflow-hidden">
                {orders.map((o, i) => (
                  <View
                    key={o._id}
                    className={`flex-row items-center gap-3 p-4 ${
                      i !== orders.length - 1 ? "border-b border-gray-200" : ""
                    }`}
                  >
                    <View className="w-10 h-10 bg-white rounded-full items-center justify-center">
                      <Ionicons name="arrow-down" size={16} color="#16a34a" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-gray-900">
                        +₹{inr(o.subtotal)}
                      </Text>
                      <Text className="text-xs text-gray-400">
                        {orderRef(o._id)} · {o.buyerName ?? "Customer"} ·{" "}
                        {fmtDay(o.updatedAt)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
