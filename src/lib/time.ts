// Time model. All times are naive Toronto local minutes since 2025-12-01 00:00 (no DST shifts, stated on the Metrics page).
// Negative values are the warm-up period. They are generated for realism and never shipped.
export const DAY = 1440;
const ORIGIN = Date.UTC(2025, 11, 1);
export const WARMUP_DAYS = 183; // 2025-06-01 to 2025-11-30
export const HISTORY_DAYS = 374; // 2025-12-01 to 2026-12-09 inclusive
export const WINDOW_START = 0;
export const CUTOFF = HISTORY_DAYS * DAY; // 2026-12-10 00:00, shipped history ends here
export const WARMUP_START = -WARMUP_DAYS * DAY;
export const AS_OF_DATE = "2026-12-09";

export function toDate(t: number): Date { return new Date(ORIGIN + t * 60000); }
export function isoDate(t: number): string { return toDate(t).toISOString().slice(0, 10); }
export function isoTime(t: number): string { return toDate(t).toISOString().slice(11, 16); }
export function monthKey(t: number): string { return toDate(t).toISOString().slice(0, 7); }
export function dayOfWeek(t: number): number { return toDate(t).getUTCDay(); } // 0 = Sunday
export function hourOf(t: number): number { return toDate(t).getUTCHours(); }
export function fromIso(date: string): number { return Math.round((Date.parse(date + "T00:00:00Z") - ORIGIN) / 60000); }
export function dayStart(t: number): number { return Math.floor(t / DAY) * DAY; }
export const OPEN_HOUR = 8, CLOSE_HOUR = 20;
/** Start of the response clock: now if inside business hours, else the next 08:00. */
export function queueTime(t: number): number {
  const h = hourOf(t);
  if (h >= OPEN_HOUR && h < CLOSE_HOUR) return t;
  const base = dayStart(t);
  return h < OPEN_HOUR ? base + OPEN_HOUR * 60 : base + DAY + OPEN_HOUR * 60;
}
export const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function monthLabel(key: string): string { return MONTH_LABELS[Number(key.slice(5, 7)) - 1] + " " + key.slice(2, 4); }
/** Month keys for a time range, in order. */
export function monthsBetween(from: number, to: number): string[] {
  const out: string[] = []; let t = dayStart(from);
  while (t < to) { const k = monthKey(t); if (out[out.length - 1] !== k) out.push(k); t += DAY; }
  return out;
}
export function daysInMonthKey(key: string): number { return new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate(); }

/** Apply one edited date to the custom range and keep from on or before to, inside the data window. */
export function pick(c: { from: number; to: number }, side: "from" | "to", iso: string): { from: number; to: number } {
  const t = Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse("2025-12-01T00:00:00Z")) / 60000);
  const lo = 0, hi = Math.round((Date.parse("2026-12-10T00:00:00Z") - Date.parse("2025-12-01T00:00:00Z")) / 60000);
  if (side === "from") { const from = Math.min(Math.max(t, lo), hi - 1440); return { from, to: Math.max(c.to, from + 1440) }; }
  const to = Math.min(Math.max(t + 1440, lo + 1440), hi); return { from: Math.min(c.from, to - 1440), to };
}
