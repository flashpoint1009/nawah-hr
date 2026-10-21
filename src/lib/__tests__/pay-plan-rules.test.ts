import { describe, expect, it } from "vitest";
import { cappedLatePermissions, parsePlanSheet, planItemTotals, resolvePayRules } from "../pay-plan-rules";

describe("pay plans", () => {
  it("plan overrides employee overtime and company multipliers", () => {
    const r = resolvePayRules({ absence_deduction_multiplier: 2 }, { overtime_after: true, overtime_rate: 1.5 }, { plan_no: 2, overtime_after: false, overtime_rate: 1, absence_deduction_multiplier: 1 });
    expect(r.overtime.after).toBe(false);
    expect(r.absenceMult).toBe(1);
    expect(r.planNo).toBe(2);
  });
  it("without a plan uses employee and company rules", () => {
    const r = resolvePayRules({ absence_deduction_multiplier: 2 }, { overtime_after: true, overtime_rate: 1.35 }, null);
    expect(r.overtime).toEqual({ early: false, after: true, rate: 1.35, tiers: null });
    expect(r.absenceMult).toBe(2);
  });
  it("only the first N late permissions count", () => {
    expect([...cappedLatePermissions(["2026-10-05", "2026-10-01", "2026-10-03"], 2)]).toEqual(["2026-10-01", "2026-10-03"]);
  });
  it("percent items use basic salary", () => {
    expect(planItemTotals([{ kind: "earning", label: "بدل", amount: 10, is_percent: true }, { kind: "deduction", label: "x", amount: 50, is_percent: false }], 5000)).toMatchObject({ earnings: 500, deductions: 50 });
  });
  it("sheet parsing reads code and plan columns", () => {
    const p = parsePlanSheet([["كود الموظف", "Plan"], [45, 1], ["106", "PLAN 3"]]);
    expect(p.rows.map((r) => [r.code, r.plan_no])).toEqual([["45", 1], ["106", 3]]);
    expect(parsePlanSheet([["كود", "خطة"], [1, 1], [1, 2]]).errors.length).toBe(1);
  });
});

import { tieredOvertimePay as tiered } from "../pay-plan-rules";
describe("tiered overtime", () => {
  it("5 hours in one day = 2h×1.35 + 2h×1.5 + 1h×2 at 1/min", () => {
    expect(tiered([300], 1, [1.35, 1.5, 2])).toBe(120 * 1.35 + 120 * 1.5 + 60 * 2);
  });
  it("tiers restart each day", () => {
    expect(tiered([120, 120], 1, [1, 2, 3])).toBe(240);
  });
});
