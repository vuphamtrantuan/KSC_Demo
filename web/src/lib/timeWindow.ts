/**
 * Vietnam-local day and half-open time window helpers.
 * Windows are [start, end) in HH:mm (24h). "24:00" means end of day.
 */

const TZ = "Asia/Ho_Chi_Minh";

/**
 * Convert an ISO timestamp to YYYY-MM-DD in Vietnam time.
 */
export function toLocalDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Working day for the daily checklist: today (VN) clamped into [dateFrom, dateTo].
 * Avoids using dateTo alone (end of period) when submissions land on "today".
 */
export function resolveTaskDate(
  dateFrom: string,
  dateTo: string,
  now: Date = new Date(),
): string {
  const today = toLocalDate(now.toISOString());
  if (dateFrom && today < dateFrom) return dateFrom;
  if (dateTo && today > dateTo) return dateTo;
  return today;
}

/** Noon Vietnam as ISO for attributing a submission to a calendar day. */
export function vietnamNoonIso(localDate: string): string {
  // +07:00 keeps toLocalDate(localDate) stable regardless of server TZ.
  return `${localDate}T12:00:00+07:00`;
}

/**
 * Minutes since local midnight for an ISO timestamp.
 */
export function toLocalMinutes(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/**
 * Parse HH:mm or 24:00 into minutes from midnight.
 */
export function parseHm(hm: string | null | undefined): number | null {
  if (!hm) return null;
  if (hm === "24:00") return 24 * 60;
  const [h, m] = hm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Half-open window check: start inclusive, end exclusive.
 * Empty window means always in-window for day-scoped metrics.
 */
export function isInWindow(
  iso: string,
  windowStart: string | null | undefined,
  windowEnd: string | null | undefined,
): boolean {
  const start = parseHm(windowStart);
  const end = parseHm(windowEnd);
  if (start === null || end === null) return true;
  const minutes = toLocalMinutes(iso);
  return minutes >= start && minutes < end;
}
