import { describe, expect, it } from "vitest";
import { leaveBalances, monthDaysPresent, monthHours, portalMonthReport, shiftMinutes, teamAbsentToday, teamPending, workedMinutes } from "../portal-rules";

describe("shiftMinutes", () => {
  it("computes a regular day shift", () => {
    expect(shiftMinutes("08:00", "17:00", false)).toBe(540);
  });
  it("wraps overnight shifts past midnight", () => {
    expect(shiftMinutes("22:00", "06:00", true)).toBe(480);
  });
});

describe("portalMonthReport", () => {
  const report = (leaves: Parameters<typeof portalMonthReport>[1] = []) => portalMonthReport([], leaves, [], [], "2026-10", "2026-10-24", [5, 6]);
  it("includes every calendar day with the employee's Friday and Saturday rest", () => {
    expect(report()).toHaveLength(31);
    expect(report().find((d) => d.date === "2026-10-02")?.status).toBe("off");
    expect(report().find((d) => d.date === "2026-10-03")?.status).toBe("off");
  });
  it("days before the company start date are not shown, so they never count as absence", () => {
    const days = portalMonthReport([], [], [], [], "2026-12", "2026-12-19", [5], "2026-09-01", "2026-12-19");
    expect(days[0]?.date).toBe("2026-12-19");
    expect(days).toHaveLength(13);
    expect(days.some((d) => d.status === "absent")).toBe(false);
    const hired = portalMonthReport([], [], [], [], "2026-12", "2026-12-19", [5], "2026-12-10", "2026-12-01");
    expect(hired[0]?.date).toBe("2026-12-10");
  });
  it("elapsed working days ignore the days before the start date", () => {
    expect(monthDaysPresent([], "2026-12", "2026-12-19", [5], "2026-12-14").elapsedWorkdays).toBe(5);
    expect(monthDaysPresent([], "2026-12", "2026-12-19", [5]).elapsedWorkdays).toBe(16);
  });
  it("distinguishes approved leave from absence and ignores pending leave", () => {
    const leave = { user_id: "u", leave_type: "annual", days: 1, paid_days: 1, status: "approved", start_date: "2026-10-04", end_date: "2026-10-04" };
    expect(report([leave]).find((d) => d.date === "2026-10-04")?.status).toBe("leave");
    expect(report([{ ...leave, status: "pending" }]).find((d) => d.date === "2026-10-04")?.status).toBe("unrecorded");
  });
  it("does not mark future working days absent", () => {
    expect(report().find((d) => d.date === "2026-10-25")?.status).toBe("future");
  });
  it("preserves exact punches and shows approved permission without treating it as a day off", () => {
    const row = { user_id: "u", date: "2026-10-04", status: "late", check_in_at: "2026-10-04T06:30:00Z", check_out_at: "2026-10-04T14:00:00Z", late_minutes: 15, overtime_minutes: 0 };
    const days = portalMonthReport([row], [], [{ request_date: row.date, status: "approved", kind: "permission", minutes: 60 }], [], "2026-10", "2026-10-24");
    expect(days.find((d) => d.date === row.date)).toMatchObject({ status: "late", checkIn: row.check_in_at, checkOut: row.check_out_at, permissionMinutes: 60 });
  });
  it("shows a company-approved holiday instead of an absent record", () => {
    const row = { user_id: "u", date: "2026-10-06", status: "absent", check_in_at: null, check_out_at: null, late_minutes: 0, overtime_minutes: 0 };
    expect(portalMonthReport([row], [], [], [{ holiday_date: row.date, name: "عيد" }], "2026-10", "2026-10-24").find((d) => d.date === row.date)?.status).toBe("holiday");
  });
});

describe("workedMinutes", () => {
  it("counts minutes between punches", () => {
    expect(workedMinutes("2026-10-01T08:00:00Z", "2026-10-01T16:00:00Z")).toBe(480);
  });
  it("returns 0 when a punch is missing", () => {
    expect(workedMinutes("2026-10-01T08:00:00Z", null)).toBe(0);
  });
});

describe("monthHours", () => {
  const rows = [
    { user_id: "u1", date: "2026-10-01", status: "present", check_in_at: "2026-10-01T08:00:00Z", check_out_at: "2026-10-01T16:00:00Z", late_minutes: 0, overtime_minutes: 0 },
    { user_id: "u1", date: "2026-10-04", status: "present", check_in_at: "2026-10-04T08:00:00Z", check_out_at: "2026-10-04T17:00:00Z", late_minutes: 0, overtime_minutes: 0 },
  ];
  it("compares worked minutes to required minutes of elapsed workdays", () => {
    // 2026-10-01 (Thu) and 2026-10-04 (Sun) are workdays; 2026-10-02 is Friday.
    const h = monthHours(rows, 540, "2026-10", "2026-10-04");
    expect(h.required).toBe(3 * 540); // Oct 1, 3, 4
    expect(h.worked).toBe(480 + 540);
    expect(h.pct).toBe(Math.round((1020 / 1620) * 100));
  });
  it("caps the percentage at 100", () => {
    const many = Array.from({ length: 4 }, (_, i) => ({
      user_id: "u1", date: `2026-10-0${i + 1}`, status: "present",
      check_in_at: "2026-10-01T06:00:00Z", check_out_at: "2026-10-01T20:00:00Z",
      late_minutes: 0, overtime_minutes: 0,
    }));
    expect(monthHours(many, 540, "2026-10", "2026-10-04").pct).toBe(100);
  });
});

describe("monthDaysPresent", () => {
  const rows = [
    { user_id: "u1", date: "2026-10-01", status: "present", check_in_at: "2026-10-01T08:00:00Z", check_out_at: null, late_minutes: 0, overtime_minutes: 0 },
    { user_id: "u1", date: "2026-10-04", status: "late", check_in_at: "2026-10-04T09:30:00Z", check_out_at: null, late_minutes: 15, overtime_minutes: 0 },
    { user_id: "u1", date: "2026-10-05", status: "absent", check_in_at: null, check_out_at: null, late_minutes: 0, overtime_minutes: 0 },
    { user_id: "u1", date: "2026-09-30", status: "present", check_in_at: "2026-09-30T08:00:00Z", check_out_at: null, late_minutes: 0, overtime_minutes: 0 },
  ];
  it("counts only days with a check-in punch inside the month", () => {
    // Elapsed workdays through 2026-10-05: Oct 1, 4, 5 (Oct 2 is Friday, Oct 3 Saturday is a workday in EG default [5]).
    const d = monthDaysPresent(rows, "2026-10", "2026-10-05");
    expect(d.attended).toBe(2);
    expect(d.elapsedWorkdays).toBe(4); // Oct 1, 3, 4, 5
    expect(d.pct).toBe(50);
  });
  it("caps the percentage at 100", () => {
    const many = Array.from({ length: 4 }, (_, i) => ({
      user_id: "u1", date: `2026-10-0${i + 1}`, status: "present",
      check_in_at: "2026-10-01T08:00:00Z", check_out_at: null, late_minutes: 0, overtime_minutes: 0,
    }));
    expect(monthDaysPresent(many, "2026-10", "2026-10-04").pct).toBe(100);
  });
});

describe("leaveBalances", () => {
  const leaves = [
    { user_id: "u1", leave_type: "annual", days: 5, paid_days: 5, status: "approved", start_date: "2026-03-01", end_date: "2026-03-05" },
    { user_id: "u1", leave_type: "casual", days: 2, paid_days: 2, status: "approved", start_date: "2026-05-10", end_date: "2026-05-11" },
    { user_id: "u1", leave_type: "sick", days: 3, paid_days: 3, status: "approved", start_date: "2026-06-01", end_date: "2026-06-03" },
    { user_id: "u1", leave_type: "annual", days: 4, paid_days: 4, status: "pending", start_date: "2026-11-01", end_date: "2026-11-04" },
    { user_id: "u1", leave_type: "annual", days: 7, paid_days: 7, status: "approved", start_date: "2025-08-01", end_date: "2025-08-07" },
  ];
  it("computes annual remaining from this-year accrual minus this-year approved paid days", () => {
    const b = leaveBalances("2020-01-01", leaves, "2026-10-22");
    expect(b.annual.total).toBe(10 * 1.75); // Jan..Oct of 2026 only (resets on 1 January)
    expect(b.annual.used).toBe(5); // 2026 approved annual paid days; last year lapsed
    expect(b.annual.remaining).toBe(10 * 1.75 - 5);
  });
  it("caps casual leave at 6 per year", () => {
    const b = leaveBalances("2020-01-01", leaves, "2026-10-22");
    expect(b.casual).toEqual({ total: 6, used: 2, remaining: 4 });
    expect(b.sick.used).toBe(3);
  });
});

describe("teamPending", () => {
  it("keeps only pending requests from direct reports, newest first", () => {
    const items = [
      { user_id: "a", status: "pending", created_at: "2026-10-01" },
      { user_id: "b", status: "pending", created_at: "2026-10-05" },
      { user_id: "a", status: "approved", created_at: "2026-10-06" },
      { user_id: "outsider", status: "pending", created_at: "2026-10-07" },
    ];
    const out = teamPending(items, ["a", "b"]);
    expect(out.map((i) => i.user_id)).toEqual(["b", "a"]);
  });
});

describe("teamAbsentToday", () => {
  it("lists team members with no punch and no approved leave today", () => {
    const rows = [{ user_id: "a", date: "2026-10-22", status: "present", check_in_at: "x", check_out_at: null, late_minutes: 0, overtime_minutes: 0 }];
    const leaves = [{ user_id: "b", leave_type: "annual", days: 1, paid_days: 1, status: "approved", start_date: "2026-10-22", end_date: "2026-10-22" }];
    expect(teamAbsentToday(["a", "b", "c"], rows, leaves, "2026-10-22")).toEqual(["c"]);
  });
});
