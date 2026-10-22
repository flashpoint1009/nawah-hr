import { describe, expect, it } from "vitest";
import { dailySeries, isWeekend, liveBoard, matchesSearch, monthDays, reportCsv, summarizeMonth, type EmployeeLite } from "../attendance-report";

const emp = (id: string, over: Partial<EmployeeLite> = {}): EmployeeLite => ({
  id, full_name: id, employee_code: id, site_id: null, shift_id: "s1", is_active: true, hr_hidden: false, ...over,
});

describe("monthly attendance report", () => {
  it("lists all days of the month including 31-day months", () => {
    expect(monthDays("2026-10")).toHaveLength(31);
    expect(monthDays("2026-10")[30]).toBe("2026-10-31");
    expect(monthDays("2026-02")).toHaveLength(28);
  });
  it("treats Friday as the Egyptian weekend", () => {
    expect(isWeekend("2026-10-23")).toBe(true); // Friday
    expect(isWeekend("2026-10-22")).toBe(false); // Thursday
  });
  it("aggregates per-employee counts and minutes", () => {
    const rows = [
      { user_id: "a", date: "2026-10-01", status: "present", late_minutes: 0, overtime_minutes: 30 },
      { user_id: "a", date: "2026-10-04", status: "late", late_minutes: 15, overtime_minutes: 0 },
      { user_id: "a", date: "2026-10-05", status: "absent", late_minutes: 0, overtime_minutes: 0 },
      { user_id: "b", date: "2026-10-01", status: "leave", late_minutes: 0, overtime_minutes: 0 },
    ];
    const [a, b] = summarizeMonth([emp("a"), emp("b")], rows, "2026-10", "2026-10-05");
    expect(a).toMatchObject({ present: 1, late: 1, absent: 1, lateMinutes: 15, overtimeMinutes: 30 });
    expect(b).toMatchObject({ leave: 1, present: 0 });
  });
  it("counts elapsed workdays with no record as unrecorded, skipping Fridays and future days", () => {
    // 2026-10-22 (Thu) and 2026-10-23 (Fri) elapsed by 24th; only Thu counts.
    const [s] = summarizeMonth([emp("a")], [], "2026-10", "2026-10-24");
    expect(s!.unrecorded).toBe(16); // Oct 1-24 minus 4 Fridays (2,9,16,23) = 20-4 = 16
  });
  it("builds a daily series for the chart", () => {
    const rows = [
      { user_id: "a", date: "2026-10-01", status: "present", late_minutes: 0, overtime_minutes: 0 },
      { user_id: "b", date: "2026-10-01", status: "absent", late_minutes: 0, overtime_minutes: 0 },
      { user_id: "c", date: "2026-10-01", status: "late", late_minutes: 5, overtime_minutes: 0 },
    ];
    const series = dailySeries(rows, "2026-10");
    expect(series).toHaveLength(31);
    expect(series[0]).toMatchObject({ day: 1, present: 2, absent: 1, leave: 0 });
  });
});

describe("live board", () => {
  it("counts not-yet-recorded active employees and missing shifts", () => {
    const emps = [emp("a"), emp("b", { shift_id: null }), emp("c", { is_active: false }), emp("d", { hr_hidden: true })];
    const rows = [{ user_id: "a", date: "2026-10-22", status: "late", late_minutes: 10, overtime_minutes: 0 }];
    const b = liveBoard(emps, rows);
    expect(b).toMatchObject({ total: 2, late: 1, notRecorded: 1, noShift: 1 });
  });
});

describe("search and export", () => {
  it("matches name, code, phone, or email", () => {
    const e = { full_name: "أحمد علي", employee_code: "F00012", phone: "01001234567", personal_email: "a@x.com" };
    expect(matchesSearch(e, "أحمد")).toBe(true);
    expect(matchesSearch(e, "f00012")).toBe(true);
    expect(matchesSearch(e, "0100")).toBe(true);
    expect(matchesSearch(e, "A@X")).toBe(true);
    expect(matchesSearch(e, "خالد")).toBe(false);
    expect(matchesSearch(e, "  ")).toBe(true);
  });
  it("exports CSV with Arabic headers and BOM", () => {
    const csv = reportCsv(new Map([["a", "أحمد"]]), [
      { user_id: "a", present: 20, late: 1, absent: 0, leave: 2, mission: 0, holiday: 0, off: 0, lateMinutes: 15, overtimeMinutes: 60, unrecorded: 0 },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("الموظف,حاضر");
    expect(csv).toContain("أحمد,20,1,0,2,0,15,60,0");
  });
});
