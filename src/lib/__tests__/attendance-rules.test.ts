import { describe, expect, it } from "vitest";

import { COUNTED_AS_PRESENT, computeDayStatus, lateFrom } from "../attendance-rules";

const base = { dayStatus: null, checkIn: null, lateMinutes: 0, onLeave: false, isHoliday: false, isWorkDay: true, isFuture: false };

describe("attendance control rules", () => {
  it("HR override beats the device reading", () => {
    expect(computeDayStatus({ ...base, dayStatus: "leave", checkIn: "2026-10-01T06:00:00Z" })).toBe("leave");
  });
  it("a workday with no punch is absent", () => {
    expect(computeDayStatus(base)).toBe("absent");
  });
  it("converted-to-penalty day is not charged as absence in payroll", () => {
    expect(COUNTED_AS_PRESENT).toContain("penalty");
    expect(COUNTED_AS_PRESENT).not.toContain("absent");
  });
  it("late minutes count after shift start beyond grace", () => {
    expect(lateFrom("09:20", "09:00", 15)).toBe(20);
    expect(lateFrom("09:10", "09:00", 15)).toBe(0);
  });
});
