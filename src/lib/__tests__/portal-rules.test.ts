import { describe, expect, it } from "vitest";
import { leaveBalances, monthDaysPresent, monthHours, shiftMinutes, teamAbsentToday, teamPending, workedMinutes } from "../portal-rules";

describe("shiftMinutes", () => {
  it("computes a regular day shift", () => {
    expect(shiftMinutes("08:00", "17:00", false)).toBe(540);
  });
  it("wraps overnight shifts past midnight", () => {
    expect(shiftMinutes("22:00", "06:00", true)).toBe(480);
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
