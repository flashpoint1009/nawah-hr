/** Company lateness policy: daily minutes from the shift and the monthly charge. Pure — the database mirrors dayLateness (attendance_lateness). */
import type { CompanyPolicy, LateTier } from "./company-policy";

type Shift = { start_time: string; end_time: string; grace_minutes: number; is_overnight?: boolean | null };
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Scheduled shift length in minutes; overnight shifts (end before start) wrap past midnight. */
export function shiftDurationMinutes(shift: Pick<Shift, "start_time" | "end_time">): number {
  const len = toMin(shift.end_time) - toMin(shift.start_time);
  return len > 0 ? len : len + 1440;
}

/**
 * Late/early minutes for one day (local Cairo HH:MM). With a daily grace mode, lateness counts only after the shift grace ends.
 * A day can never carry more late/early minutes than the shift length: a mispaired or stray punch
 * (e.g. a 21:13 punch against a 09:00–17:00 shift) is capped at the shift length instead of storing impossible values.
 */
export function dayLateness(
  checkIn: string | null,
  checkOut: string | null,
  shift: Shift | null | undefined,
  mode: CompanyPolicy["late_grace_mode"],
): { late: number; early: number } {
  if (!checkIn || !shift) return { late: 0, early: 0 };
  const duration = shiftDurationMinutes(shift);
  const raw = Math.min(Math.max(0, toMin(checkIn) - toMin(shift.start_time)), duration);
  const grace = mode === "daily" || mode === "daily_monthly" ? shift.grace_minutes || 0 : 0;
  const late = Math.max(0, raw - grace);
  const early = checkOut && !shift.is_overnight ? Math.min(Math.max(0, toMin(shift.end_time) - toMin(checkOut)), duration) : 0;
  return { late, early };
}

/**
 * Bounds a stored day's late/early minutes to the working day (`maxMinutesPerDay`, usually work_hours_per_day × 60).
 * Rows written before the cap existed can hold impossible values (733 دقيقة في يوم واحد);
 * payroll and reports must never charge more than one working day of minutes per day.
 */
export function capDayMinutes<T extends { late_minutes: number; early_leave_minutes?: number | null }>(
  rows: T[],
  maxMinutesPerDay: number,
): T[] {
  const cap = Math.max(0, maxMinutesPerDay);
  const clamp = (v: number | null | undefined) => Math.min(Math.max(0, v ?? 0), cap);
  return rows.map((r) => ({
    ...r,
    late_minutes: clamp(r.late_minutes),
    early_leave_minutes: r.early_leave_minutes == null ? r.early_leave_minutes : clamp(r.early_leave_minutes),
  }));
}

/** Day fraction for a late day of `minutes` under the tier table. */
export function tierDaysFor(minutes: number, tiers: LateTier[]): number {
  if (minutes <= 0) return 0;
  for (const t of tiers) if (t.up_to === null || minutes <= t.up_to) return t.days;
  return tiers.at(-1)?.days ?? 0;
}

export type LateDay = { date: string; late_minutes: number; early_leave_minutes?: number | null };
type LatePolicy = Pick<CompanyPolicy, "late_grace_mode" | "late_monthly_grace_minutes" | "early_leave_mode" | "late_deduction_method" | "late_tiers">;

/**
 * Chargeable lateness for one payroll cycle. The monthly pool (monthly modes) is used up day by day in date order;
 * after it runs out every minute counts. `minutes` are deducted at minute value, `tierDays` at day value.
 */
export function chargeableLateness(days: LateDay[], p: LatePolicy) {
  let pool = p.late_grace_mode === "monthly" || p.late_grace_mode === "daily_monthly" ? Math.max(0, p.late_monthly_grace_minutes) : 0;
  let minutes = 0, tierDays = 0, excused = 0;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const early = Math.max(0, d.early_leave_minutes ?? 0);
    const m = Math.max(0, d.late_minutes) + (p.early_leave_mode === "with_late" ? early : 0);
    const used = Math.min(pool, m);
    pool -= used;
    excused += used;
    const rest = m - used;
    if (p.late_deduction_method === "tiers") tierDays += tierDaysFor(rest, p.late_tiers);
    else minutes += rest;
    if (p.early_leave_mode === "separate") minutes += early;
  }
  return { minutes, tierDays: Math.round(tierDays * 100) / 100, excused, poolLeft: pool };
}
