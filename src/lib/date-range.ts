/** Pure "from – to" date range helpers (YYYY-MM-DD, Cairo calendar). No React/DB imports. */

export type DateRange = { from: string; to: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) => iso(new Date(parse(s).getTime() + n * 86_400_000));

/** Today's calendar date in Cairo (follows Egyptian summer/winter time). */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Swap reversed ends; a missing end becomes a single day. */
export function normalizeRange(from: string, to?: string | null): DateRange {
  const end = to || from;
  return from <= end ? { from, to: end } : { from: end, to: from };
}

/** Every calendar day in the range, inclusive. */
export function rangeDays({ from, to }: DateRange): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 1000; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isSingleDay = (r: DateRange) => r.from === r.to;

export function monthRange(ym: string): DateRange {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  return { from: `${ym}-01`, to: iso(new Date(Date.UTC(y, m, 0))) };
}

/** The Egyptian week starts on Saturday. */
export type RangePreset = { key: string; label: string; range: DateRange };
export function rangePresets(today: string): RangePreset[] {
  const dow = parse(today).getUTCDay(); // 0 Sun … 6 Sat
  const weekStart = addDays(today, -((dow + 1) % 7));
  const ym = today.slice(0, 7);
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const prevYm = iso(new Date(Date.UTC(y, m - 2, 1))).slice(0, 7);
  return [
    { key: "today", label: "اليوم", range: { from: today, to: today } },
    { key: "yesterday", label: "أمس", range: { from: addDays(today, -1), to: addDays(today, -1) } },
    { key: "week", label: "هذا الأسبوع", range: { from: weekStart, to: today } },
    { key: "month", label: "هذا الشهر", range: { from: `${ym}-01`, to: today } },
    { key: "last-month", label: "الشهر الماضي", range: monthRange(prevYm) },
    { key: "30d", label: "آخر ٣٠ يومًا", range: { from: addDays(today, -29), to: today } },
  ];
}

/** Short label for a button: "2026-10-01 ← 2026-10-21" or a single day. */
export function rangeLabel(r: DateRange): string {
  return isSingleDay(r) ? r.from : `${r.from} → ${r.to}`;
}
