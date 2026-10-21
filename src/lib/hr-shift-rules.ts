/** Shift timing rules: Ramadan times apply only between the configured dates (inclusive). */
export type ShiftRow = { work_start: string; work_end: string; ramadan_start: string | null; ramadan_end: string | null; grace_minutes: number };
export type RamadanRange = { ramadan_from: string | null; ramadan_to: string | null } | null | undefined;

export const SHIFT_SLOTS = [1, 2, 3, 4, 5, 6] as const;
export const OVERTIME_MULTIPLIERS = ["1", "1.25", "1.35", "1.5", "1.75", "2"] as const;

export function isRamadan(date: string, range: RamadanRange): boolean {
  return !!range?.ramadan_from && !!range?.ramadan_to && date >= range.ramadan_from && date <= range.ramadan_to;
}

export function shiftTimesOn(shift: ShiftRow, date: string, range: RamadanRange) {
  const ramadan = isRamadan(date, range);
  return {
    start: String((ramadan && shift.ramadan_start) || shift.work_start).slice(0, 5),
    end: String((ramadan && shift.ramadan_end) || shift.work_end).slice(0, 5),
    grace: Number(shift.grace_minutes ?? 15),
    ramadan,
  };
}

const CAIRO_HM = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hour12: false });
const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const isoMin = (iso: string) => toMin(CAIRO_HM.format(new Date(iso)));

/** Overtime minutes for one day: early arrival before shift start and/or staying after shift end (Cairo time). */
export function overtimeMinutes(
  rec: { check_in_at: string | null; check_out_at: string | null },
  times: { start: string; end: string },
  policy: { early: boolean; after: boolean; capEndMin?: number | null },
) {
  let early = 0, after = 0;
  if (policy.early && rec.check_in_at) early = Math.max(0, toMin(times.start) - isoMin(rec.check_in_at));
  if (policy.after && rec.check_out_at) {
    let out = isoMin(rec.check_out_at);
    // Overnight checkout (e.g. 01:00 after a day shift) counts on the same work day.
    if (rec.check_in_at && Date.parse(rec.check_out_at) > Date.parse(rec.check_in_at) && out < isoMin(rec.check_in_at)) out += 1440;
    if (policy.capEndMin != null) out = Math.min(out, policy.capEndMin);
    after = Math.max(0, out - toMin(times.end));
  }
  return { early, after };
}

/** Overtime pay = minutes × minute rate × multiplier (e.g. 1 or 1.5). */
export const overtimePay = (minutes: number, minuteRate: number, multiplier: number) =>
  Math.round(Math.max(0, minutes) * minuteRate * Math.max(0, multiplier) * 100) / 100;
