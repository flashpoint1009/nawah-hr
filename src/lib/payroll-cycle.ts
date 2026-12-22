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
  /** Company «بداية الاحتساب»: days before it are not judged (no absence, no unpaid day). */
  startDate?: string | null;
  rows: { date: string; status: string }[];
  /** Approved leave / mission requests covering days with no attendance row. */
  approvedLeave: { start: string; end: string }[];
  /** Company-approved official holiday dates — always paid, never deducted. */
  holidays: string[];
  /** 5 = Friday (Egyptian weekly rest). */
  weekendDays?: number[];
};

export type PaidDaysResult = {
  cycleDays: number;
  paidDays: number;
  /** Present / late / mission days (attended). */
  workedDays: number;
  /** Leave days (recorded leave or covered by an approved request). */
  leaveDays: number;
  absentDays: number;
  /** Approved official holidays in the cycle (paid even if marked absent or not recorded). */
  holidayDays: number;
  /** Days with no record at all — unpaid, one day each. */
  unrecordedDays: number;
  /** Days before hire — not employed yet, unpaid. */
  beforeHireDays: number;
  /** Days before the company attendance start date — not judged, neither paid nor deducted. */
  beforeStartDays: number;
  /** Days after `today` — not judged. */
  pendingDays: number;
};

/** Classify every day of the cycle for an attendance-based employee. */
export function attendancePaidDays(i: PaidDaysInput): PaidDaysResult {
  const weekend = new Set(i.weekendDays ?? [5]);
  const holidays = new Set(i.holidays);
  const byDate = new Map(i.rows.map((r) => [r.date, r.status]));
  const coveredByLeave = (d: string) => i.approvedLeave.some((l) => d >= l.start && d <= l.end);
  const out: PaidDaysResult = { cycleDays: 0, paidDays: 0, workedDays: 0, leaveDays: 0, absentDays: 0, holidayDays: 0, unrecordedDays: 0, beforeHireDays: 0, beforeStartDays: 0, pendingDays: 0 };
  for (const d of rangeDays(i.cycle)) {
    out.cycleDays++;
    if (i.hireDate && d < i.hireDate) { out.beforeHireDays++; continue; }
    // Before the company's start date the system was not tracking attendance: never an absence, never a deduction.
    if (i.startDate && d < i.startDate) { out.beforeStartDays++; continue; }
    const status = byDate.get(d);
    // Rule: an approved official holiday is a paid day off — never absence, never unpaid.
    if (holidays.has(d) && (!status || status === "absent" || status === "holiday" || status === "off")) { out.paidDays++; out.holidayDays++; continue; }
    if (status === "absent") { out.absentDays++; continue; }
    if (status && PAID_STATUSES.has(status)) {
      out.paidDays++;
      if (status === "present" || status === "late" || status === "mission") out.workedDays++;
      if (status === "leave") out.leaveDays++;
      continue;
    }
    if (weekend.has(new Date(`${d}T00:00:00Z`).getUTCDay())) { out.paidDays++; continue; }
    if (coveredByLeave(d)) { out.paidDays++; out.leaveDays++; continue; }
    if (d > i.today) { out.pendingDays++; continue; }
    out.unrecordedDays++;
  }
  return out;
}

/** Days of the cycle after `today` — not judged yet, so a run made now cannot deduct them. 0 once the cycle has ended. */
export function daysLeftInCycle(cycle: DateRange, today: string): number {
  return rangeDays(cycle).filter((d) => d > today).length;
}

/** Rows dated on an approved official holiday never carry lateness or forgotten-punch charges. */
export function withoutHolidays<T extends { date: string }>(rows: T[], holidays: Iterable<string>): T[] {
  const set = new Set(holidays);
  return rows.filter((r) => !set.has(r.date));
}
