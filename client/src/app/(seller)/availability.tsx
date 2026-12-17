import { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen } from "../../components/ui/Screen";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../lib/auth-context";
import { updateMyAvailability } from "../../api/sellers";
import { AQUA } from "../../lib/theme";
import { toastError, toastSuccess } from "../../lib/toast";
import {
  generateSlotsFromAvailability,
  groupSlotsByDay,
  formatSlotTime,
} from "../../lib/slots";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SLOT_LENGTHS = [60, 90, 120, 180];
const CAPACITY_PRESETS = [0, 5, 10, 20] as const;

// Recommended production defaults.
const DEFAULT_SLOT_MINUTES = 120; // 2-hour windows
const DEFAULT_CAPACITY = 0; // unlimited

type SlotMode = "default" | "custom";

function formatHHMM(t: string) {
  const [hStr, m] = t.split(":");
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h %= 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

function formatSlotLength(m: number) {
  return m % 60 === 0 ? `${m / 60}h` : `${m}m`;
}

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function isDefaultConfig(slotMinutes: number, capacity: number) {
  return slotMinutes === DEFAULT_SLOT_MINUTES && capacity === DEFAULT_CAPACITY;
}

export default function AvailabilityScreen() {
  const insets = useSafeAreaInsets();
  const { user, setLocalUser } = useAuth();
  const av = user?.availability;

  const initialSlot = av?.slotMinutes ?? DEFAULT_SLOT_MINUTES;
  const initialCap = av?.capacityPerSlot ?? DEFAULT_CAPACITY;

  const [enabled, setEnabled] = useState(av?.schedulingEnabled ?? false);
  const [openTime, setOpenTime] = useState(av?.openTime ?? "06:00");
  const [closeTime, setCloseTime] = useState(av?.closeTime ?? "22:00");
  const [daysOff, setDaysOff] = useState<number[]>(av?.daysOff ?? []);
  const [mode, setMode] = useState<SlotMode>(() =>
    isDefaultConfig(initialSlot, initialCap) ? "default" : "custom"
  );
  const [slotMinutes, setSlotMinutes] = useState(initialSlot);
  const [capacity, setCapacity] = useState(initialCap);
  const [saving, setSaving] = useState(false);
  const [previewDayKey, setPreviewDayKey] = useState<string | null>(null);
  const [picking, setPicking] = useState<null | "open" | "close">(null);

  const TIMES = useMemo(() => {
    const arr: string[] = [];
    for (let h = 0; h < 24; h++) {
      for (const m of ["00", "30"]) {
        arr.push(`${String(h).padStart(2, "0")}:${m}`);
      }
    }
    return arr;
  }, []);

  // Effective values used for preview + save.
  const effectiveSlot =
    mode === "default" ? DEFAULT_SLOT_MINUTES : slotMinutes;
  const effectiveCap = mode === "default" ? DEFAULT_CAPACITY : capacity;

  const windowMinutes = toMin(closeTime) - toMin(openTime);
  const hoursInvalid = openTime >= closeTime;
  const slotTooLong = !hoursInvalid && effectiveSlot > windowMinutes;
  const allDaysOff = daysOff.length >= 7;
  const slotsPerDay =
    hoursInvalid || effectiveSlot <= 0
      ? 0
      : Math.floor(windowMinutes / effectiveSlot);

  const previewSlots = useMemo(
    () =>
      generateSlotsFromAvailability({
        schedulingEnabled: enabled,
        openTime,
        closeTime,
        slotMinutes: effectiveSlot,
        daysOff,
      }),
    [enabled, openTime, closeTime, effectiveSlot, daysOff]
  );
  const previewDays = useMemo(
    () => groupSlotsByDay(previewSlots),
    [previewSlots]
  );
  const selectedPreviewDay =
    previewDays.find((d) => d.key === previewDayKey) ?? previewDays[0] ?? null;

  useEffect(() => {
    if (previewDays.length === 0) {
      if (previewDayKey !== null) setPreviewDayKey(null);
      return;
    }
    if (!previewDays.some((d) => d.key === previewDayKey)) {
      setPreviewDayKey(previewDays[0].key);
    }
  }, [previewDays, previewDayKey]);

  const configBroken = enabled && (hoursInvalid || slotTooLong || allDaysOff);
  const previewEmptySoft =
    enabled && !configBroken && previewSlots.length === 0;

  const daysOffLabel =
    daysOff.length === 0
      ? "No days off"
      : daysOff
          .slice()
          .sort((a, b) => a - b)
          .map((i) => WEEKDAYS[i])
          .join(", ") + " off";

  const capacityLabel =
    effectiveCap === 0 ? "Unlimited jars" : `${effectiveCap} jars/slot`;
  const summaryLine = `${formatHHMM(openTime)} – ${formatHHMM(closeTime)} · ${formatSlotLength(effectiveSlot)} windows · ${capacityLabel} · ${daysOffLabel}`;

  function selectMode(next: SlotMode) {
    setMode(next);
    if (next === "default") {
      setSlotMinutes(DEFAULT_SLOT_MINUTES);
      setCapacity(DEFAULT_CAPACITY);
    }
  }

  function toggleDayOff(d: number) {
    setDaysOff((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    );
  }

  async function save() {
    if (Number.isNaN(effectiveCap) || effectiveCap < 0) {
      toastError({
        title: "Invalid capacity",
        message: "Capacity must be 0 (unlimited) or more.",
      });
      return;
    }
    if (enabled && hoursInvalid) {
      toastError({
        title: "Invalid hours",
        message: "Close time must be after open time.",
      });
      return;
    }
    if (enabled && slotTooLong) {
      toastError({
        title: "Slot too long",
        message: "Slot length is longer than your working window — no slots can be offered.",
      });
      return;
    }
    if (enabled && allDaysOff) {
      toastError({
        title: "All days off",
        message: "At least one working day is required when scheduling is on.",
      });
      return;
    }
    try {
      setSaving(true);
      const updated = await updateMyAvailability({
        schedulingEnabled: enabled,
        openTime,
        closeTime,
        slotMinutes: effectiveSlot,
        capacityPerSlot: effectiveCap,
        daysOff,
      });
      if (user) await setLocalUser({ ...user, availability: updated });
      toastSuccess({
        title: "Saved",
        message: enabled
          ? "Buyers can schedule deliveries within your hours. ASAP is off."
          : "Scheduled delivery is turned off.",
      });
    } catch (e: any) {
      toastError({
        title: "Couldn't save",
        message: e?.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title="Delivery Hours"
        subtitle="Let buyers schedule deliveries"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <View className="mx-5 mt-4 bg-white border border-gray-100 rounded-2xl p-4 flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <View className="w-10 h-10 bg-aqua-100 rounded-xl items-center justify-center">
              <Ionicons name="calendar-outline" size={18} color={AQUA} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-gray-900">
                Scheduled Delivery
              </Text>
              <Text className="text-xs text-gray-500">
                {enabled
                  ? "Buyers book a delivery window (ASAP is off)"
                  : "Buyers can only order ASAP"}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => setEnabled((v) => !v)}
            className={`w-12 h-7 rounded-full p-1 ${
              enabled ? "bg-aqua-500" : "bg-gray-300"
            }`}
          >
            <View
              className={`w-5 h-5 rounded-full bg-white ${
                enabled ? "self-end" : "self-start"
              }`}
            />
          </TouchableOpacity>
        </View>

        {!enabled ? (
          <View className="mx-5 mt-6 bg-gray-50 rounded-2xl p-8 items-center">
            <View className="w-14 h-14 rounded-full bg-aqua-50 items-center justify-center mb-3">
              <Ionicons name="calendar-outline" size={28} color={AQUA} />
            </View>
            <Text className="text-sm font-semibold text-gray-900 text-center">
              Turn on to let buyers book delivery slots
            </Text>
            <Text className="text-xs text-gray-400 text-center mt-2 leading-5">
              Set your hours and days off. Use Default settings, or Custom for
              slot length and jar limits. Turning this on disables ASAP for
              buyers.
            </Text>
          </View>
        ) : (
          <>
            <View className="mx-5 mt-4 bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 flex-row gap-2">
              <Ionicons name="information-circle-outline" size={18} color="#d97706" />
              <Text className="text-xs text-amber-800 flex-1 leading-4">
                Scheduling is on — buyers must pick a time slot. ASAP ordering
                is turned off for them.
              </Text>
            </View>

            <View className="mx-5 mt-4 bg-aqua-50 border border-aqua-100 rounded-2xl px-4 py-3">
              <Text className="text-[11px] font-bold text-aqua-600 uppercase tracking-wide mb-1">
                Summary
              </Text>
              <Text className="text-sm font-semibold text-gray-900">
                {summaryLine}
              </Text>
            </View>

            <View className="px-5 mt-6">
              <Text className="text-base font-bold text-gray-900 mb-3">
                Working Hours
              </Text>
              <View className="flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setPicking("open")}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl p-4"
                >
                  <Text className="text-xs text-gray-500 mb-1">Opens</Text>
                  <Text className="text-base font-bold text-gray-900">
                    {formatHHMM(openTime)}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPicking("close")}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-2xl p-4"
                >
                  <Text className="text-xs text-gray-500 mb-1">Closes</Text>
                  <Text className="text-base font-bold text-gray-900">
                    {formatHHMM(closeTime)}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View className="px-5 mt-6">
              <Text className="text-base font-bold text-gray-900 mb-3">
                Days Off
              </Text>
              <View className="flex-row gap-2">
                {WEEKDAYS.map((d, i) => {
                  const off = daysOff.includes(i);
                  return (
                    <TouchableOpacity
                      key={d}
                      onPress={() => toggleDayOff(i)}
                      className={`flex-1 rounded-xl border-2 py-3 items-center ${
                        off
                          ? "border-red-300 bg-red-50"
                          : "border-gray-200 bg-white"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          off ? "text-red-500" : "text-gray-700"
                        }`}
                      >
                        {d}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text className="text-xs text-gray-400 mt-3">
                Tap a day to mark it closed — no slots will be offered.
              </Text>
            </View>

            {/* Default vs Custom */}
            <View className="px-5 mt-6">
              <Text className="text-base font-bold text-gray-900 mb-3">
                Slot settings
              </Text>
              <View className="flex-row bg-gray-100 rounded-2xl p-1">
                <TouchableOpacity
                  onPress={() => selectMode("default")}
                  className={`flex-1 py-2.5 rounded-xl items-center ${
                    mode === "default" ? "bg-white" : ""
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      mode === "default" ? "text-aqua-600" : "text-gray-500"
                    }`}
                  >
                    Default
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => selectMode("custom")}
                  className={`flex-1 py-2.5 rounded-xl items-center ${
                    mode === "custom" ? "bg-white" : ""
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      mode === "custom" ? "text-aqua-600" : "text-gray-500"
                    }`}
                  >
                    Custom
                  </Text>
                </TouchableOpacity>
              </View>

              {mode === "default" ? (
                <View className="mt-3 bg-gray-50 border border-gray-200 rounded-2xl p-4">
                  <View className="flex-row items-center gap-2 mb-2">
                    <Ionicons name="sparkles-outline" size={16} color={AQUA} />
                    <Text className="text-sm font-semibold text-gray-900">
                      Recommended
                    </Text>
                  </View>
                  <Text className="text-xs text-gray-500 leading-5">
                    2-hour delivery windows · Unlimited jars per window.
                    Simple for most sellers — buyers pick a time at checkout.
                  </Text>
                </View>
              ) : (
                <>
                  <Text className="text-sm font-semibold text-gray-900 mt-4 mb-2">
                    Slot length
                  </Text>
                  <Text className="text-xs text-gray-400 mb-2">
                    How long each delivery window is (e.g. 2h → 8–10, 10–12…).
                  </Text>
                  <View className="flex-row gap-2">
                    {SLOT_LENGTHS.map((m) => (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setSlotMinutes(m)}
                        className={`flex-1 rounded-xl border-2 py-3 items-center ${
                          slotMinutes === m
                            ? "border-aqua-500 bg-aqua-50"
                            : "border-gray-200 bg-white"
                        }`}
                      >
                        <Text
                          className={`text-sm font-semibold ${
                            slotMinutes === m
                              ? "text-aqua-600"
                              : "text-gray-700"
                          }`}
                        >
                          {formatSlotLength(m)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text className="text-xs text-gray-400 mt-2">
                    About {slotsPerDay} slot{slotsPerDay === 1 ? "" : "s"} per
                    working day.
                  </Text>

                  <Text className="text-sm font-semibold text-gray-900 mt-5 mb-2">
                    Jars per slot
                  </Text>
                  <Text className="text-xs text-gray-400 mb-2">
                    Max jars you accept in one window (0 = unlimited).
                  </Text>
                  <View className="flex-row gap-2 mb-3">
                    {CAPACITY_PRESETS.map((n) => {
                      const active = capacity === n;
                      return (
                        <TouchableOpacity
                          key={n}
                          onPress={() => setCapacity(n)}
                          className={`flex-1 rounded-xl border-2 py-2.5 items-center ${
                            active
                              ? "border-aqua-500 bg-aqua-50"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active ? "text-aqua-600" : "text-gray-700"
                            }`}
                          >
                            {n === 0 ? "Unlimited" : String(n)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <View className="flex-row items-center justify-between bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3">
                    <Text className="text-sm text-gray-600">Custom</Text>
                    <View className="flex-row items-center gap-3">
                      <TouchableOpacity
                        onPress={() => setCapacity((c) => Math.max(0, c - 1))}
                        className="w-9 h-9 rounded-full bg-white border border-gray-200 items-center justify-center"
                      >
                        <Ionicons name="remove" size={18} color="#374151" />
                      </TouchableOpacity>
                      <Text className="text-base font-bold text-gray-900 min-w-[36px] text-center">
                        {capacity === 0 ? "∞" : capacity}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setCapacity((c) => c + 1)}
                        className="w-9 h-9 rounded-full bg-white border border-gray-200 items-center justify-center"
                      >
                        <Ionicons name="add" size={18} color="#374151" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              )}
            </View>

            {(hoursInvalid ||
              slotTooLong ||
              allDaysOff ||
              previewEmptySoft) && (
              <View className="px-5 mt-5 gap-2">
                {hoursInvalid && (
                  <View className="bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                    <Ionicons
                      name="alert-circle-outline"
                      size={18}
                      color="#d97706"
                    />
                    <Text className="text-xs text-amber-700 flex-1">
                      Close time must be after open time — no slots can be
                      offered.
                    </Text>
                  </View>
                )}
                {slotTooLong && (
                  <View className="bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                    <Ionicons
                      name="alert-circle-outline"
                      size={18}
                      color="#d97706"
                    />
                    <Text className="text-xs text-amber-700 flex-1">
                      Slot length is longer than your working window — no slots
                      will be offered.
                    </Text>
                  </View>
                )}
                {allDaysOff && (
                  <View className="bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                    <Ionicons
                      name="alert-circle-outline"
                      size={18}
                      color="#d97706"
                    />
                    <Text className="text-xs text-amber-700 flex-1">
                      All days are off — leave at least one day open.
                    </Text>
                  </View>
                )}
                {previewEmptySoft && (
                  <View className="bg-amber-50 rounded-2xl p-4 flex-row gap-2">
                    <Ionicons
                      name="information-circle-outline"
                      size={18}
                      color="#d97706"
                    />
                    <Text className="text-xs text-amber-700 flex-1">
                      No upcoming slots right now (today&apos;s windows may
                      have already passed). Buyers will see later slots when
                      available.
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View className="mx-5 mt-6 mb-4 bg-white border border-gray-100 rounded-2xl p-4">
              <Text className="text-[11px] font-bold text-aqua-600 uppercase tracking-wide mb-1">
                Buyers will see
              </Text>
              <Text className="text-xs text-gray-400 mb-3">
                Live preview of the next 2 days of bookable windows.
              </Text>

              {previewDays.length === 0 ? (
                <Text className="text-xs text-gray-400 py-2">
                  No bookable slots with the current settings.
                </Text>
              ) : (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingRight: 4 }}
                  >
                    {previewDays.map((d) => {
                      const active = d.key === selectedPreviewDay?.key;
                      return (
                        <TouchableOpacity
                          key={d.key}
                          onPress={() => setPreviewDayKey(d.key)}
                          className={`items-center rounded-2xl px-4 py-2.5 border-2 ${
                            active
                              ? "border-aqua-500 bg-aqua-50"
                              : "border-gray-200 bg-white"
                          }`}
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

                  <View className="flex-row flex-wrap gap-2 mt-3">
                    {(selectedPreviewDay?.slots ?? []).map((s) => (
                      <View
                        key={s.start}
                        className="rounded-xl px-3.5 py-2.5 border border-gray-200 bg-gray-50"
                      >
                        <Text className="text-xs font-semibold text-gray-700">
                          {formatSlotTime(s)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View
        className="px-5 pt-3 border-t border-gray-100 bg-white"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Button
          label="Save Settings"
          loading={saving}
          disabled={configBroken}
          onPress={save}
          className="rounded-2xl"
        />
      </View>

      <Modal
        visible={picking !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPicking(null)}
      >
        <View className="flex-1 bg-black/40 justify-end">
          <View className="bg-white rounded-t-3xl max-h-[70%]">
            <View className="px-5 pt-5 pb-3 flex-row items-center justify-between">
              <Text className="text-lg font-bold text-gray-900">
                {picking === "open" ? "Opening time" : "Closing time"}
              </Text>
              <TouchableOpacity onPress={() => setPicking(null)}>
                <Ionicons name="close" size={22} color="#9ca3af" />
              </TouchableOpacity>
            </View>
            <ScrollView className="px-5 pb-8">
              {TIMES.map((t) => {
                const current =
                  picking === "open" ? openTime === t : closeTime === t;
                return (
                  <TouchableOpacity
                    key={t}
                    onPress={() => {
                      if (picking === "open") setOpenTime(t);
                      else setCloseTime(t);
                      setPicking(null);
                    }}
                    className={`py-3 px-3 rounded-xl mb-1 flex-row items-center justify-between ${
                      current ? "bg-aqua-50" : ""
                    }`}
                  >
                    <Text
                      className={`text-base ${
                        current
                          ? "text-aqua-600 font-bold"
                          : "text-gray-800"
                      }`}
                    >
                      {formatHHMM(t)}
                    </Text>
                    {current && (
                      <Ionicons name="checkmark" size={18} color={AQUA} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
