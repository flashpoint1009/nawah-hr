import { describe, expect, it } from "vitest";
import { estimateCost, estimateMixedCost, PLAN_FEATURES } from "../pricing-rules";

describe("estimateCost", () => {
  it("charges 1 EGP per employee per day = 30/month", () => {
    expect(estimateCost(50)).toEqual({ employees: 50, daily: 50, monthly: 1500, yearly: 18000 });
  });
  it("ignores negative and fractional input", () => {
    expect(estimateCost(-3).monthly).toBe(0);
    expect(estimateCost(10.7).monthly).toBe(300);
  });
});

describe("approved mixed employee pricing", () => {
  it("charges attendance-only employees 30 EGP without GPS or payroll", () => {
    expect(estimateMixedCost({ attendance: 1, location: 0, field: 0 }).monthly).toBe(30);
    expect(PLAN_FEATURES.attendance).toEqual({ attendanceReports: true, selfie: true, fixedGps: false, payroll: false, employeeRequests: false, field: false });
  });
  it("charges fixed-location employees 50 EGP with payroll and requests", () => {
    expect(estimateMixedCost({ attendance: 0, location: 1, field: 0 }).monthly).toBe(50);
    expect(PLAN_FEATURES.location).toEqual({ attendanceReports: true, selfie: true, fixedGps: true, payroll: true, employeeRequests: true, field: false });
  });
  it("adds 100 only to selected field employees on the 50 EGP plan", () => {
    const result = estimateMixedCost({ attendance: 5, location: 15, field: 5 });
    expect(result.breakdown).toEqual({ attendance: 150, location: 750, field: 750 });
    expect(result.employees).toBe(25);
    expect(result.monthly).toBe(1650);
    expect(PLAN_FEATURES.field.field).toBe(true);
  });
  it("normalizes invalid inputs and supports an empty estimate", () => {
    expect(estimateMixedCost({ attendance: -2, location: NaN, field: Infinity }).monthly).toBe(0);
    expect(estimateMixedCost({ attendance: 2.8, location: 1.9, field: 0 }).monthly).toBe(110);
  });
});
