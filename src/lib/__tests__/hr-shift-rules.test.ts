import { describe, expect, it } from "vitest";
import { shiftTimesOn, overtimePay, OVERTIME_MULTIPLIERS } from "../hr-shift-rules";

const shift = { work_start: "09:00:00", work_end: "17:00:00", ramadan_start: "09:30:00", ramadan_end: "16:00:00", grace_minutes: 15 };
const range = { ramadan_from: "2027-02-08", ramadan_to: "2027-03-09" };

describe("shift times", () => {
  it("supports overtime at 1.35 with the saved multiplier", () => {
    expect(OVERTIME_MULTIPLIERS).toContain("1.35");
    expect(overtimePay(60, 1, 1.35)).toBe(81);
  });
  it("uses normal 9:00-17:00 outside Ramadan", () => {
    expect(shiftTimesOn(shift, "2027-01-10", range)).toMatchObject({ start: "09:00", end: "17:00" });
  });
  it("uses Ramadan 9:30-16:00 inside the Ramadan dates", () => {
    expect(shiftTimesOn(shift, "2027-02-08", range)).toMatchObject({ start: "09:30", end: "16:00" });
  });
  it("falls back to normal times when no Ramadan dates are set", () => {
    expect(shiftTimesOn(shift, "2027-02-20", null)).toMatchObject({ start: "09:00", end: "17:00" });
  });
});
