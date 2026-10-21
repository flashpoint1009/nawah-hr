import { describe, expect, it } from "vitest";
import { normalizeDayMinutes, cappedAfterOvertime, forgottenPunchOutcome, cairoIsoAt } from "../factory-attendance-rules";

describe("factory attendance rules", () => {
  it("checkout at 01:00 after an 08:00 check-in stays on the same work day", () => {
    expect(normalizeDayMinutes(480, 60)).toEqual({ inMin: 480, outMin: 1500, overnight: true });
  });
  it("checkout at 06:00 or later before check-in is treated as swapped, not overnight", () => {
    expect(normalizeDayMinutes(900, 400)).toEqual({ inMin: 400, outMin: 900, overnight: false });
  });
  it("overnight checkout timestamp lands on the next calendar day", () => {
    expect(cairoIsoAt("2026-10-20", 1500)).toBe("2026-10-20T22:00:00.000Z");
  });
  it("overtime stops at 21:00", () => {
    expect(cappedAfterOvertime(1500, 17 * 60)).toBe(240);
    expect(cappedAfterOvertime(19 * 60, 17 * 60)).toBe(120);
  });
  it("first two forgotten punches in a month are free, the third deducts a day", () => {
    expect(forgottenPunchOutcome(0).deductDay).toBe(false);
    expect(forgottenPunchOutcome(1).deductDay).toBe(false);
    expect(forgottenPunchOutcome(2).deductDay).toBe(true);
  });
});
