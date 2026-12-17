import type { DeliverySlot } from "../api/orders";

// A calendar day's worth of bookable slots, ready for the date picker.
export interface SlotDay {
  key: string; // local YYYY-MM-DD
  title: string; // "Today" | "Tomorrow" | weekday short e.g. "Tue"
  subtitle: string; // "22 Jul"
  slots: DeliverySlot[];
  hasOpen: boolean; // at least one slot that can fit the cart (or any non-full)
}

/** True when a slot still has room for `jarsNeeded` jars (unlimited = always). */
export function slotFits(
  slot: DeliverySlot,
  jarsNeeded: number = 1
): boolean {
  if (slot.full) return false;
  if (slot.remaining == null) return true; // unlimited
  return slot.remaining >= jarsNeeded;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Local YYYY-MM-DD key for grouping (avoids UTC day-boundary drift).
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayTitle(d: Date, now: Date): string {
  const a = new Date(now);
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  const diff = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return WEEKDAYS[b.getDay()];
}

function clock(d: Date): string {
  let h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h %= 12;
  if (h === 0) h = 12;
  return `${h}:${min} ${ampm}`;
}

// "2:00 – 4:00 PM" — drops the redundant meridiem on the start when it matches.
export function formatSlotTime(slot: DeliverySlot): string {
  const start = new Date(slot.start);
  const end = new Date(slot.end);
  const startClock = clock(start);
  const endClock = clock(end);
  const startAmpm = startClock.slice(-2);
  const endAmpm = endClock.slice(-2);
  if (startAmpm === endAmpm) {
    return `${startClock.slice(0, -3)} – ${endClock}`;
  }
  return `${startClock} – ${endClock}`;
}

// Minimal seller availability config needed to preview slots on the client.
export interface AvailabilityConfig {
  schedulingEnabled?: boolean;
  openTime?: string; // "HH:MM" 24h
  closeTime?: string; // "HH:MM" 24h
  slotMinutes?: number;
  daysOff?: number[]; // 0=Sun … 6=Sat
}

// "HH:MM" (24h) -> minutes since midnight, or null if malformed.
function parseHHMM(str?: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str ?? "").trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Client-side mirror of backend/utils/slots.js `generateSlots`, so the seller
 * can preview exactly what buyers will see. Skips past slots and days off.
 */
export function generateSlotsFromAvailability(
  availability: AvailabilityConfig | null | undefined,
  { horizonDays = 2, now = new Date() }: { horizonDays?: number; now?: Date } = {}
): DeliverySlot[] {
  if (!availability || !availability.schedulingEnabled) return [];

  const openMin = parseHHMM(availability.openTime);
  const closeMin = parseHHMM(availability.closeTime);
  const slotMinutes = Number(availability.slotMinutes) || 0;

  if (
    openMin == null ||
    closeMin == null ||
    slotMinutes <= 0 ||
    closeMin <= openMin
  ) {
    return [];
  }

  const daysOff = new Set((availability.daysOff ?? []).map(Number));
  const slots: DeliverySlot[] = [];

  for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    day.setHours(0, 0, 0, 0);
    if (daysOff.has(day.getDay())) continue;

    for (let t = openMin; t + slotMinutes <= closeMin; t += slotMinutes) {
      const start = new Date(day);
      start.setMinutes(t);
      const end = new Date(day);
      end.setMinutes(t + slotMinutes);

      if (start <= now) continue; // drop slots that already started

      slots.push({
        start: start.toISOString(),
        end: end.toISOString(),
        label: `${dayTitle(start, now)} ${clock(start)} - ${clock(end)}`,
      });
    }
  }

  return slots;
}

// Group flat seller slots into calendar days, preserving slot order.
// When `jarsNeeded` is set, a day only counts as open if at least one slot
// can fit that many jars (so oversized carts don't land on full-looking days).
export function groupSlotsByDay(
  slots: DeliverySlot[],
  now: Date = new Date(),
  jarsNeeded: number = 1
): SlotDay[] {
  const byKey = new Map<string, SlotDay>();
  for (const slot of slots) {
    const key = dayKey(slot.start);
    let day = byKey.get(key);
    if (!day) {
      const d = new Date(slot.start);
      day = {
        key,
        title: dayTitle(d, now),
        subtitle: `${d.getDate()} ${MONTHS[d.getMonth()]}`,
        slots: [],
        hasOpen: false,
      };
      byKey.set(key, day);
    }
    day.slots.push(slot);
    if (slotFits(slot, jarsNeeded)) day.hasOpen = true;
  }
  return Array.from(byKey.values());
}
