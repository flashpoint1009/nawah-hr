/** Payroll cycle and attendance-based paid days. Pure — no React/DOM/DB imports. */
import { rangeDays, type DateRange } from "./date-range";

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

/**
 * Period of the payroll month `ym` (YYYY-MM). startDay 1 = calendar month;
 * startDay 25 = from the 25th of the previous month to the 24th of `ym`.
 */
export function payrollCycle(ym: string, startDay = 1): DateRange {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  if (startDay <= 1) return { from: iso(y, m, 1), to: iso(y, m + 1, 0) };
  return { from: iso(y, m - 1, startDay), to: iso(y, m, startDay - 1) };
}

/** Payroll month whose cycle contains `date`. */
export function payrollMonthOf(date: string, startDay = 1): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  if (startDay > 1 && d >= startDay) return iso(y, m + 1, 1).slice(0, 7);
  return date.slice(0, 7);
}

/** Statuses that are paid days (present/late/mission/paid leave/rest/holiday). "absent" is never paid. */
export const PAID_STATUSES = new Set(["present", "late", "mission", "leave", "holiday", "off"]);

export type PaidDaysInput = {
  cycle: DateRange;
  /** Days after this are not judged yet (payroll generated before the cycle ends). */
  today: string;
  hireDate?: string | null;
  rows: { date: string; status: string }[];
  /** Approved leave / mission requests covering days with no attendance row. */
  approvedLeave: { start: string; end: string }[];
  /** Official holiday dates (actual day off). */
  holidays: string[];
  /** 5 = Friday (Egyptian weekly rest). */
  weekendDays?: number[];
};

export type PaidDaysResult = {
  cycleDays: number;
  paidDays: number;
  absentDays: number;
  /** Days with no record at all — unpaid, one day each. */
  unrecordedDays: number;
  /** Days before hire — not employed yet, unpaid. */
  beforeHireDays: number;
  /** Days after `today` — not judged. */
  pendingDays: number;
};

/** Classify every day of the cycle for an attendance-based employee. */
export function attendancePaidDays(i: PaidDaysInput): PaidDaysResult {
  const weekend = new Set(i.weekendDays ?? [5]);
  const holidays = new Set(i.holidays);
  const byDate = new Map(i.rows.map((r) => [r.date, r.status]));
  const coveredByLeave = (d: string) => i.approvedLeave.some((l) => d >= l.start && d <= l.end);
  const out: PaidDaysResult = { cycleDays: 0, paidDays: 0, absentDays: 0, unrecordedDays: 0, beforeHireDays: 0, pendingDays: 0 };
  for (const d of rangeDays(i.cycle)) {
    out.cycleDays++;
    if (i.hireDate && d < i.hireDate) { out.beforeHireDays++; continue; }
    const status = byDate.get(d);
    if (status === "absent") { out.absentDays++; continue; }
    if (status && PAID_STATUSES.has(status)) { out.paidDays++; continue; }
    if (weekend.has(new Date(`${d}T00:00:00Z`).getUTCDay()) || holidays.has(d) || coveredByLeave(d)) { out.paidDays++; continue; }
    if (d > i.today) { out.pendingDays++; continue; }
    out.unrecordedDays++;
  }
  return out;
}
