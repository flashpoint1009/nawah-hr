import { describe, expect, it } from "vitest";
import { buildDayPatch, cairoIso, consecutiveRuns, formFromRow, lineTotals, monthLines } from "../attendance-edit";

const base = { status: "late" as const, checkIn: "09:20", checkOut: "17:00", lateMinutes: 20, earlyMinutes: 0, overtimeMinutes: 0, reason: "إذن من المدير" };

describe("retroactive attendance edits", () => {
  it("reducing late minutes to zero turns the day into present", () => {
    const { patch } = buildDayPatch("2026-10-05", { ...base, lateMinutes: 0 });
    expect(patch?.status).toBe("present");
    expect(patch?.late_minutes).toBe(0);
  });

  it("reduced late minutes are kept as entered", () => {
    expect(buildDayPatch("2026-10-05", { ...base, lateMinutes: 5 }).patch?.late_minutes).toBe(5);
  });

  it("a reason is required for every edit", () => {
    expect(buildDayPatch("2026-10-05", { ...base, reason: " " }).errors).toContain("سبب التعديل إلزامي (3 أحرف على الأقل)");
  });

  it("leave / mission / absent clear lateness, early leave and times", () => {
    const { patch } = buildDayPatch("2026-10-05", { ...base, status: "leave", earlyMinutes: 30 });
    expect(patch).toMatchObject({ status: "leave", late_minutes: 0, early_leave_minutes: 0, check_in_at: null, check_out_at: null });
  });

  it("negative or fractional minutes are rejected", () => {
    expect(buildDayPatch("2026-10-05", { ...base, lateMinutes: -1 }).patch).toBeNull();
    expect(buildDayPatch("2026-10-05", { ...base, earlyMinutes: 2.5 }).patch).toBeNull();
  });

  it("Cairo times follow summer/winter offset and overnight checkout goes to next day", () => {
    expect(cairoIso("2026-07-01", "08:00")).toBe("2026-07-01T05:00:00.000Z");
    expect(cairoIso("2026-12-01", "08:00")).toBe("2026-12-01T06:00:00.000Z");
    expect(cairoIso("2026-12-01", "02:00", "20:00")).toBe("2026-12-02T00:00:00.000Z");
  });

  it("month grid lists every day; unrecorded workdays are counted, Fridays are not", () => {
    const lines = monthLines({ from: "2026-10-01", to: "2026-10-03" }, [
      { id: "a", date: "2026-10-01", status: "late", check_in_at: null, check_out_at: null, late_minutes: 15, early_leave_minutes: 5, overtime_minutes: 0 },
    ]);
    expect(lines.map((l) => !!l.row)).toEqual([true, false, false]);
    const t = lineTotals(lines, [5]); // 2026-10-02 is Friday
    expect(t.late).toBe(1);
    expect(t.unrecorded).toBe(1);
    expect(t.lateMinutes).toBe(15);
  });

  it("selected days become one leave per consecutive run", () => {
    expect(consecutiveRuns(["2026-10-07", "2026-10-05", "2026-10-06", "2026-10-10"])).toEqual([
      { from: "2026-10-05", to: "2026-10-07" }, { from: "2026-10-10", to: "2026-10-10" },
    ]);
  });

  it("form prefill from an empty day starts as present with no minutes", () => {
    expect(formFromRow(null)).toMatchObject({ status: "present", lateMinutes: 0, checkIn: "" });
  });
});
