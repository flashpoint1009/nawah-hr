/**
 * Timezone-aware date helpers. No hardcoded country/offset assumptions:
 * every function takes the tenant's IANA timezone.
 */

export const DEFAULT_TIMEZONE = "Asia/Riyadh";

function parts(date: Date, timeZone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short",
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return out;
}

/** Calendar date (YYYY-MM-DD) in the tenant timezone. */
export function workDateIn(timeZone: string, date: Date = new Date()): string {
  const p = parts(date, timeZone || DEFAULT_TIMEZONE);
  return `${p['year']}-${p['month']}-${p['day']}`;
}

/** Minutes since midnight in the tenant timezone. */
export function minutesIn(timeZone: string, date: Date = new Date()): number {
  const p = parts(date, timeZone || DEFAULT_TIMEZONE);
  return Number(p['hour']) * 60 + Number(p['minute']);
}

/** Day of week in the tenant timezone: 0 = Sunday. */
export function weekdayIn(timeZone: string, date: Date = new Date()): number {
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const p = parts(date, timeZone || DEFAULT_TIMEZONE);
  return map[p['weekday'] ?? "Sun"] ?? 0;
}

/** First day of the current month (YYYY-MM-DD) in the tenant timezone. */
export function monthStartIn(timeZone: string, date: Date = new Date()): string {
  const p = parts(date, timeZone || DEFAULT_TIMEZONE);
  return `${p['year']}-${p['month']}-01`;
}

/** Shift a YYYY-MM-DD date string by a number of days. */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "HH:MM" -> minutes since midnight. */
export function parseClock(value: string | null | undefined): number | null {
  if (!value) return null;
  const [h, m] = value.split(":");
  if (h === undefined || m === undefined) return null;
  return Number(h) * 60 + Number(m);
}

export function formatDateTimeIn(
  value: string | Date | null | undefined,
  timeZone: string,
  locale: string,
  opts: Intl.DateTimeFormatOptions = {},
): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale || "ar", {
    timeZone: timeZone || DEFAULT_TIMEZONE,
    ...opts,
  }).format(d);
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale || "ar", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
