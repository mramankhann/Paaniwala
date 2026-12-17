// Turns a seller's availability config into concrete upcoming delivery slots.
//
// Slots are computed in server-local time (assumed IST). Each slot is a
// { start, end, label } window; the buyer picks one and sends start/end back,
// and the backend re-runs this to re-validate (never trusts client times).

// Parse "HH:MM" (24h) into minutes-since-midnight, or null if malformed.
function parseHHMM(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str ?? "").trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

// "4:00 PM" style clock label for a Date, using its local time.
function formatClock(d) {
  let h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h %= 12;
  if (h === 0) h = 12;
  return `${h}:${min} ${ampm}`;
}

// "Today" / "Tomorrow" / short weekday for the day the slot falls on.
function dayPrefix(slotStart, now) {
  const a = new Date(now);
  a.setHours(0, 0, 0, 0);
  const b = new Date(slotStart);
  b.setHours(0, 0, 0, 0);
  const diffDays = Math.round((b - a) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  return b.toLocaleDateString(undefined, { weekday: "short" });
}

/**
 * Generate concrete future delivery slots from a seller's availability.
 *
 * @param {object} availability  seller.availability sub-doc
 * @param {object} [opts]
 * @param {number} [opts.horizonDays=2]  how many days ahead to generate (incl. today)
 * @param {Date}   [opts.now=new Date()]  reference "now" (past slots are skipped)
 * @returns {Array<{start:string,end:string,label:string}>}  ISO start/end + label
 */
function generateSlots(availability, { horizonDays = 2, now = new Date() } = {}) {
  if (!availability || !availability.schedulingEnabled) return [];

  const openMin = parseHHMM(availability.openTime);
  const closeMin = parseHHMM(availability.closeTime);
  const slotMinutes = Number(availability.slotMinutes) || 0;

  // Guard against nonsensical windows so we never emit garbage / loop forever.
  if (
    openMin == null ||
    closeMin == null ||
    slotMinutes <= 0 ||
    closeMin <= openMin
  ) {
    return [];
  }

  const daysOff = new Set((availability.daysOff ?? []).map(Number));
  const slots = [];

  for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    day.setHours(0, 0, 0, 0);
    if (daysOff.has(day.getDay())) continue;

    // Step the daily window; only keep whole slots that fit before close.
    for (let t = openMin; t + slotMinutes <= closeMin; t += slotMinutes) {
      const start = new Date(day);
      start.setMinutes(t); // minutes overflow into hours correctly
      const end = new Date(day);
      end.setMinutes(t + slotMinutes);

      if (start <= now) continue; // drop slots that already started

      slots.push({
        start: start.toISOString(),
        end: end.toISOString(),
        label: `${dayPrefix(start, now)} ${formatClock(start)} - ${formatClock(end)}`,
      });
    }
  }

  return slots;
}

module.exports = { generateSlots, parseHHMM };
