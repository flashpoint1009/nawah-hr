import { describe, expect, it } from "vitest";
import {
  ANNUAL_BILLABLE_MONTHS,
  estimatePlanCost,
  FIELD_REP_PRICE,
  INCLUDED_FIELD_REPS,
  PLAN_TIERS,
  TRIAL_COMPANIES_LIMIT,
} from "../pricing-rules";

describe("tiered company pricing", () => {
  it("matches the attendance-only tiers (299 / 599 / 1200)", () => {
    expect(PLAN_TIERS.attendance).toEqual([
      { maxEmployees: 20, monthly: 299 },
      { maxEmployees: 50, monthly: 599 },
      { maxEmployees: 150, monthly: 1200 },
    ]);
    expect(estimatePlanCost({ track: "attendance", tier: 20, fieldReps: 0 }).monthly).toBe(299);
    expect(estimatePlanCost({ track: "attendance", tier: 50, fieldReps: 0 }).monthly).toBe(599);
    expect(estimatePlanCost({ track: "attendance", tier: 150, fieldReps: 0 }).monthly).toBe(1200);
  });

  it("matches the attendance + payroll + requests tiers (500 / 1000 / 2000)", () => {
    expect(PLAN_TIERS.full).toEqual([
      { maxEmployees: 20, monthly: 500 },
      { maxEmployees: 50, monthly: 1000 },
      { maxEmployees: 150, monthly: 2000 },
    ]);
    expect(estimatePlanCost({ track: "full", tier: 20, fieldReps: 0 }).monthly).toBe(500);
    expect(estimatePlanCost({ track: "full", tier: 50, fieldReps: 0 }).monthly).toBe(1000);
    expect(estimatePlanCost({ track: "full", tier: 150, fieldReps: 0 }).monthly).toBe(2000);
  });

  it("includes the first 5 field reps free and charges 30 EGP per additional rep", () => {
    expect(INCLUDED_FIELD_REPS).toBe(5);
    expect(FIELD_REP_PRICE).toBe(30);
    const withinIncluded = estimatePlanCost({ track: "full", tier: 50, fieldReps: 5 });
    expect(withinIncluded.billableFieldReps).toBe(0);
    expect(withinIncluded.fieldMonthly).toBe(0);
    expect(withinIncluded.monthly).toBe(1000);

    const extraReps = estimatePlanCost({ track: "full", tier: 50, fieldReps: 12 });
    expect(extraReps.includedFieldReps).toBe(5);
    expect(extraReps.billableFieldReps).toBe(7);
    expect(extraReps.fieldMonthly).toBe(210);
    expect(extraReps.monthly).toBe(1210);
  });

  it("charges 10 months for annual billing instead of 12 and offers trial for first 10 companies", () => {
    expect(ANNUAL_BILLABLE_MONTHS).toBe(10);
    expect(TRIAL_COMPANIES_LIMIT).toBe(10);
    const r = estimatePlanCost({ track: "attendance", tier: 50, fieldReps: 8 });
    // 599 + (8 - 5) * 30 = 689/mo -> 6890/yr, saving 1378
    expect(r.monthly).toBe(689);
    expect(r.yearly).toBe(6890);
    expect(r.yearlySavings).toBe(1378);
  });

  it("normalizes negative, NaN, and fractional field rep inputs", () => {
    expect(estimatePlanCost({ track: "attendance", tier: 20, fieldReps: -4 }).fieldReps).toBe(0);
    expect(estimatePlanCost({ track: "attendance", tier: 20, fieldReps: NaN }).fieldReps).toBe(0);
    expect(estimatePlanCost({ track: "attendance", tier: 20, fieldReps: 7.9 }).billableFieldReps).toBe(2);
  });
});
