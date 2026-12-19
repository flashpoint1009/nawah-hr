/** Pure rules for the phone portal (employee & manager views) — no React/DB imports. */

import { annualAccrued, CASUAL_MAX_PER_YEAR } from "./leave-rules";
import type { CompanyPolicy } from "./company-policy";
import { monthDays, isWeekend } from "./attendance-report";

export type PortalAttendance = {
  user_id: string;
  date: string; // YYYY-MM-DD
  status: string;
  check_in_at: string | null;
  check_out_at: string | null;
  late_minutes: number;
  overtime_minutes: number;
};

export type PortalLeave = {
  user_id: string;
  leave_type: string;
  days: number;
  paid_days: number;
  status: string;
  start_date: string;
  end_date: string;
};

/** Minutes between shift start and end; overnight shifts wrap past midnight. */
export function shiftMinutes(start: string, end: string, isOvernight: boolean): number {
  const [sh, sm] = start.split(":").map(Number) as [number, number];
  const [eh, em] = end.split(":").map(Number) as [number, number];
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (isOvernight && diff <= 0) diff += 1440;
  return Math.max(0, diff);
}

/** Minutes actually worked between two punches; 0 when either is missing. */
export function workedMinutes(checkIn: string | null, checkOut: string | null): number {
  if (!checkIn || !checkOut) return 0;
  const diff = (Date.parse(checkOut) - Date.parse(checkIn)) / 60000;
  return diff > 0 ? Math.round(diff) : 0;
}

export type MonthHours = { worked: number; required: number; pct: number };

/**
 * Month-hours progress: worked punch minutes vs required minutes
 * (elapsed working days × shift length). Fridays don't count as required.
 */
export function monthHours(rows: PortalAttendance[], shiftMin: number, ym: string, today: string, weekendDays: readonly number[] = [5]): MonthHours {
  const elapsedWorkdays = monthDays(ym).filter((d) => d <= today && !isWeekend(d, weekendDays)).length;
  const required = elapsedWorkdays * shiftMin;
  const worked = rows
    .filter((r) => r.date.startsWith(ym))
    .reduce((s, r) => s + workedMinutes(r.check_in_at, r.check_out_at), 0);
  const pct = required > 0 ? Math.min(100, Math.round((worked / required) * 100)) : 0;
  return { worked, required, pct };
}

export type MonthDays = { attended: number; elapsedWorkdays: number; pct: number };

/** The later of the hire date and the company start date: the first day attendance is judged. */
export function laterDate(a?: string | null, b?: string | null): string | null {
  if (a && b) return a >= b ? a : b;
  return a ?? b ?? null;
}

export type DailyAttendanceStatus = "present" | "late" | "absent" | "leave" | "mission" | "off" | "holiday" | "unrecorded" | "future";
export type PortalPermission = { request_date: string; kind: string; status: string; minutes: number };
export type PortalDay = {
  date: string;
  status: DailyAttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  leaveType: string | null;
  holidayName: string | null;
  permissionMinutes: number;
};

/** Read-only calendar: approved time off is distinguished from missing records. */
export function portalMonthReport(
  rows: PortalAttendance[], leaves: PortalLeave[], permissions: PortalPermission[],
  holidays: { holiday_date: string; name: string }[], ym: string, today: string,
  weekendDays: readonly number[] = [5], hireDate?: string, startDate?: string | null,
): PortalDay[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const judgedFrom = laterDate(hireDate, startDate);
  return monthDays(ym).filter((date) => !judgedFrom || date >= judgedFrom).map((date) => {
    const row = byDate.get(date);
    const leave = leaves.find((l) => l.status === "approved" && l.start_date <= date && l.end_date >= date);
    const holiday = holidays.find((h) => h.holiday_date === date);
    const punched = Boolean(row?.check_in_at || row?.check_out_at);
    let status: DailyAttendanceStatus;
    if (punched) status = row?.status === "late" || (row?.late_minutes ?? 0) > 0 ? "late" : "present";
    else if (holiday) status = "holiday";
    else if (isWeekend(date, weekendDays) || row?.status === "off") status = "off";
    else if (leave) status = leave.leave_type === "mission" ? "mission" : "leave";
    else if (date > today) status = "future";
    else if (row && ["absent", "leave", "mission", "holiday"].includes(row.status)) status = row.status as DailyAttendanceStatus;
    else status = "unrecorded";
    return {
      date, status, checkIn: row?.check_in_at ?? null, checkOut: row?.check_out_at ?? null,
      leaveType: leave?.leave_type ?? null, holidayName: holiday?.name ?? null,
      permissionMinutes: permissions.filter((p) => p.status === "approved" && p.kind === "permission" && p.request_date === date).reduce((sum, p) => sum + p.minutes, 0),
    };
  });
}

/**
 * Month-attendance progress in days: days with an actual check-in punch vs
 * elapsed working days. Fridays (or the company's weekend days) don't count.
 */
export function monthDaysPresent(rows: PortalAttendance[], ym: string, today: string, weekendDays: readonly number[] = [5], startDate?: string | null): MonthDays {
  const elapsedWorkdays = monthDays(ym).filter((d) => d <= today && !isWeekend(d, weekendDays) && (!startDate || d >= startDate)).length;
  const attended = rows.filter((r) => r.date.startsWith(ym) && r.check_in_at).length;
  const pct = elapsedWorkdays > 0 ? Math.min(100, Math.round((attended / elapsedWorkdays) * 100)) : 0;
  return { attended, elapsedWorkdays, pct };
}

export type LeaveBalances = {
  annual: { total: number; used: number; remaining: number };
  casual: { total: number; used: number; remaining: number };
  sick: { used: number };
};

/** Leave balances for the portal cards: annual accrues 1.75/month within the current year only (resets on 1 January), casual capped at 6/year, sick counted. */
export function leaveBalances(hireDate: string, leaves: PortalLeave[], today: string, policy?: Partial<CompanyPolicy>): LeaveBalances {
  const casualMax = policy?.casual_max_per_year ?? CASUAL_MAX_PER_YEAR;
  const year = today.slice(0, 4);
  const approved = leaves.filter((l) => l.status === "approved");
  const thisYear = approved.filter((l) => l.start_date.startsWith(year));
  const sum = (rows: PortalLeave[], type: string, field: "days" | "paid_days") =>
    rows.filter((l) => l.leave_type === type).reduce((s, l) => s + l[field], 0);
  const annualTotal = annualAccrued(hireDate, today, policy);
  const annualUsed = sum(thisYear, "annual", "paid_days"); // same-year only, like the accrual
  const casualUsed = sum(thisYear, "casual", "days");
  return {
    annual: { total: annualTotal, used: annualUsed, remaining: annualTotal - annualUsed },
    casual: { total: casualMax, used: casualUsed, remaining: Math.max(0, casualMax - casualUsed) },
    sick: { used: sum(thisYear, "sick", "days") },
  };
}

export type PortalRequest = {
  user_id: string;
  status: string;
  created_at: string;
};

/** Pending requests submitted by the manager's direct reports, newest first. */
export function teamPending<T extends PortalRequest>(items: T[], teamIds: string[]): T[] {
  const team = new Set(teamIds);
  return items
    .filter((i) => team.has(i.user_id) && i.status === "pending")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Team members with no attendance row today and no approved leave covering today. */
export function teamAbsentToday(
  teamIds: string[],
  rows: PortalAttendance[],
  leaves: PortalLeave[],
  today: string,
): string[] {
  const recorded = new Set(rows.filter((r) => r.date === today).map((r) => r.user_id));
  const onLeave = new Set(
    leaves
      .filter((l) => l.status === "approved" && l.start_date <= today && today <= l.end_date)
      .map((l) => l.user_id),
  );
  return teamIds.filter((id) => !recorded.has(id) && !onLeave.has(id));
}
