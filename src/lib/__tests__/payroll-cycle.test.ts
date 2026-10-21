import { describe, expect, it } from "vitest";
import { payrollCycle } from "../payroll-cycle";

describe("payrollCycle", () => {
  it("calendar month when cycle starts on day 1", () => {
    expect(payrollCycle("2026-02", 1)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });
  it("25 → 24 cycle: September salary covers 25 Aug to 24 Sep", () => {
    expect(payrollCycle("2026-09", 25)).toEqual({ start: "2026-08-25", end: "2026-09-24" });
  });
  it("January cycle crosses the year", () => {
    expect(payrollCycle("2026-01", 25)).toEqual({ start: "2025-12-25", end: "2026-01-24" });
  });
});
