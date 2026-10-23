import { describe, expect, it } from "vitest";
import { cairoToday, monthRange, normalizeRange, rangeDays, rangePresets } from "../date-range";
import { summarizeRange } from "../attendance-report";

describe("from – to date ranges", () => {
  it("swaps reversed ends and turns a missing end into one day", () => {
    expect(normalizeRange("2026-10-21", "2026-10-01")).toEqual({ from: "2026-10-01", to: "2026-10-21" });
    expect(normalizeRange("2026-10-05", null)).toEqual({ from: "2026-10-05", to: "2026-10-05" });
  });

  it("lists every day inclusively, across months", () => {
    expect(rangeDays({ from: "2026-09-29", to: "2026-10-02" })).toEqual(["2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02"]);
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("starts the week on Saturday and last month on the 1st", () => {
    const p = Object.fromEntries(rangePresets("2026-10-22").map((x) => [x.key, x.range])); // Thursday
    expect(p["week"]).toEqual({ from: "2026-10-17", to: "2026-10-22" });
    expect(p["last-month"]).toEqual({ from: "2026-09-01", to: "2026-09-30" });
    expect(p["month"]).toEqual({ from: "2026-10-01", to: "2026-10-22" });
  });

  it("reads today's date in Cairo time, not UTC", () => {
    expect(cairoToday(new Date("2026-10-22T22:30:00Z"))).toBe("2026-10-23"); // summer, UTC+3
    expect(cairoToday(new Date("2026-12-01T22:30:00Z"))).toBe("2026-12-02"); // winter, UTC+2
    expect(cairoToday(new Date("2026-12-01T21:30:00Z"))).toBe("2026-12-01");
  });

  it("summarizes only days inside the chosen range", () => {
    const emp = { id: "u1", full_name: "a", employee_code: "1", site_id: null, shift_id: null, is_active: true, hr_hidden: false };
    const rows = [
      { user_id: "u1", date: "2026-09-30", status: "present", late_minutes: 5, overtime_minutes: 0 },
      { user_id: "u1", date: "2026-10-01", status: "mission", late_minutes: 0, overtime_minutes: 0 },
      { user_id: "u1", date: "2026-10-03", status: "late", late_minutes: 12, overtime_minutes: 0 },
    ];
    const [s] = summarizeRange([emp], rows, { from: "2026-10-01", to: "2026-10-03" }, "2026-10-22");
    expect([s!.present, s!.mission, s!.late, s!.lateMinutes]).toEqual([0, 1, 1, 12]);
    expect(s!.unrecorded).toBe(0); // 10-02 is Friday (weekend)
  });
});

describe("attendance report uses each employee's rest days", () => {
  it("Saturday is unrecorded for Friday-only plans and rest for Friday+Saturday plans", async () => {
    const { summarizeRange } = await import("../attendance-report");
    const emp = { id: "u1", full_name: "A", employee_code: "1", site_id: null, shift_id: null, is_active: true, hr_hidden: false } as never;
    const range = { from: "2026-10-23", to: "2026-10-24" }; // Fri, Sat
    expect(summarizeRange([emp], [], range, "2026-10-31")[0]!.unrecorded).toBe(1);
    expect(summarizeRange([emp], [], range, "2026-10-31", () => [5, 6])[0]!.unrecorded).toBe(0);
  });
});
