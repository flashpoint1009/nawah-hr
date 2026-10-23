import { describe, expect, it } from "vitest";
import { mergeHolidayCalendar, pendingHolidays } from "../official-holidays";

const suggested = [
  { official: "2026-10-06", holiday_date: "2026-10-08", name: "6 أكتوبر" },
  { official: "2026-07-23", holiday_date: "2026-07-23", name: "23 يوليو" },
];

describe("official holiday calendar", () => {
  it("suggestions are pending until HR approves them", () => {
    const rows = mergeHolidayCalendar(suggested, []);
    expect(rows.every((r) => r.approvedId === null)).toBe(true);
    expect(pendingHolidays(rows)).toHaveLength(2);
  });
  it("an approved holiday moved to another day replaces its suggestion", () => {
    const rows = mergeHolidayCalendar(suggested, [{ id: "a", holiday_date: "2026-10-06", official_date: "2026-10-06", name: "6 أكتوبر" }]);
    expect(rows.map((r) => [r.date, r.approvedId])).toEqual([["2026-07-23", null], ["2026-10-06", "a"]]);
    expect(pendingHolidays(rows).map((p) => p.holiday_date)).toEqual(["2026-07-23"]);
  });
  it("company-only holidays appear as approved", () => {
    const rows = mergeHolidayCalendar([], [{ id: "x", holiday_date: "2026-11-01", official_date: null, name: "عطلة الشركة" }]);
    expect(rows[0]).toMatchObject({ date: "2026-11-01", approvedId: "x" });
  });
});
