/** Pure aggregation for the attendance report (any from–to range) — no React/DB imports. */

import { monthRange, rangeDays, type DateRange } from "./date-range";

export type AttendanceRow = {
  user_id: string;
  date: string; // YYYY-MM-DD
  status: string;
  late_minutes: number;
  overtime_minutes: number;
};

export type EmployeeLite = {
  id: string;
  full_name: string | null;
  employee_code: string | null;
  site_id: string | null;
  shift_id: string | null;
  is_active: boolean;
  hr_hidden: boolean;
};

export type EmployeeMonthSummary = {
  user_id: string;
  present: number;
  late: number;
  absent: number;
  leave: number;
  mission: number;
  holiday: number;
  off: number;
  lateMinutes: number;
  overtimeMinutes: number;
  unrecorded: number; // working days elapsed with no row at all
};

/** Calendar days of a YYYY-MM month, as YYYY-MM-DD strings. */
export function monthDays(ym: string): string[] {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
}

/** Is `date` a weekly rest day? Default: Friday only (Egyptian weekend); pass the employee's own rest days. */
export function isWeekend(date: string, weekendDays: readonly number[] = [5]): boolean {
  return weekendDays.includes(new Date(date + "T00:00:00Z").getUTCDay());
}

export function summarizeMonth(employees: EmployeeLite[], rows: AttendanceRow[], ym: string, today: string): EmployeeMonthSummary[] {
  return summarizeRange(employees, rows, monthRange(ym), today);
}

/** Per-employee totals over a from–to range; "unrecorded" counts elapsed workdays (per the employee's own rest days) with no row. */
export function summarizeRange<E extends EmployeeLite>(
  employees: E[], rows: AttendanceRow[], range: DateRange, today: string,
  weekendFor: (e: E) => readonly number[] = () => [5],
): EmployeeMonthSummary[] {
  const inRange = rows.filter((r) => r.date >= range.from && r.date <= range.to);
  const elapsed = rangeDays(range).filter((d) => d <= today);
  return employees.map((e) => {
    const weekend = weekendFor(e);
    const elapsedWorkdays = elapsed.filter((d) => !isWeekend(d, weekend));
    const mine = inRange.filter((r) => r.user_id === e.id);
    const byStatus = (s: string) => mine.filter((r) => r.status === s).length;
    const recordedDates = new Set(mine.map((r) => r.date));
    return {
      user_id: e.id,
      present: byStatus("present"),
      late: byStatus("late"),
      absent: byStatus("absent"),
      leave: byStatus("leave"),
      mission: byStatus("mission"),
      holiday: byStatus("holiday"),
      off: byStatus("off"),
      lateMinutes: mine.reduce((s, r) => s + r.late_minutes, 0),
      overtimeMinutes: mine.reduce((s, r) => s + r.overtime_minutes, 0),
      unrecorded: elapsedWorkdays.filter((d) => !recordedDates.has(d)).length,
    };
  });
}

/** Per-day counts for the chart: present+late+mission vs absent vs leave. */
export function dailySeries(rows: AttendanceRow[], ymOrRange: string | DateRange) {
  const range = typeof ymOrRange === "string" ? monthRange(ymOrRange) : ymOrRange;
  return rangeDays(range).map((d) => {
    const day = rows.filter((r) => r.date === d);
    return {
      date: d,
      day: Number(d.slice(8)),
      present: day.filter((r) => r.status === "present" || r.status === "late" || r.status === "mission").length,
      absent: day.filter((r) => r.status === "absent").length,
      leave: day.filter((r) => r.status === "leave").length,
    };
  });
}

/** Live board counters for one date. */
export function liveBoard(employees: EmployeeLite[], rows: AttendanceRow[]) {
  const active = employees.filter((e) => e.is_active && !e.hr_hidden);
  const byStatus = (s: string) => rows.filter((r) => r.status === s && active.some((e) => e.id === r.user_id)).length;
  const recorded = new Set(rows.map((r) => r.user_id));
  return {
    total: active.length,
    onTime: byStatus("present"),
    late: byStatus("late"),
    absent: byStatus("absent"),
    leave: byStatus("leave"),
    holiday: byStatus("holiday") + byStatus("off"),
    mission: byStatus("mission"),
    notRecorded: active.filter((e) => !recorded.has(e.id)).length,
    noShift: active.filter((e) => !e.shift_id).length,
  };
}

/** Multi-field search: name, code, phone, email — case/diacritic tolerant. */
export function matchesSearch(e: { full_name: string | null; employee_code: string | null; phone?: string | null; personal_email?: string | null }, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [e.full_name, e.employee_code, e.phone, e.personal_email]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(needle));
}

/** CSV export (Arabic headers, BOM for Excel). */
export function reportCsv(names: Map<string, string>, summaries: EmployeeMonthSummary[]): string {
  const head = "الموظف,حاضر,متأخر,غائب,إجازة,مأمورية,دقائق تأخير,دقائق إضافي,أيام بلا تسجيل";
  const lines = summaries.map((s) =>
    [names.get(s.user_id) ?? s.user_id, s.present, s.late, s.absent, s.leave, s.mission, s.lateMinutes, s.overtimeMinutes, s.unrecorded].join(","),
  );
  return "﻿" + [head, ...lines].join("\n");
}
