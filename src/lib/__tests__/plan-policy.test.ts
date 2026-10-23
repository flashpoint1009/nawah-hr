import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY } from "../company-policy";
import { effectivePolicy, planOverrides, planRuleColumns } from "../plan-policy";
import { draftToPlanRow, emptyDraft, planToDraft, validateStep } from "../pay-plan-wizard";

const company = { ...DEFAULT_POLICY, weekend_days: [5], cycle_start_day: 25, default_shift_id: "s1" };

describe("rules inside a pay plan", () => {
  it("administration plan: Friday + Saturday; sales plan follows the company (Friday only)", () => {
    expect(effectivePolicy(company, { weekend_days: [5, 6] }).weekend_days).toEqual([5, 6]);
    expect(effectivePolicy(company, { weekend_days: null }).weekend_days).toEqual([5]);
    expect(effectivePolicy(company, null).weekend_days).toEqual([5]);
  });
  it("payroll cycle and default shift stay the company's unless the plan sets a shift", () => {
    const p = effectivePolicy(company, { weekend_days: [5, 6], cycle_start_day: 1 } as never);
    expect(p.cycle_start_day).toBe(25);
    expect(p.default_shift_id).toBe("s1");
  });
  it("only groups switched on are saved; the rest stay empty (= company)", () => {
    const cols = planRuleColumns({ ...company, weekend_days: [5, 6], casual_max_per_year: 7 }, { attendance: true, penalties: false, leave: false });
    expect(cols.weekend_days).toEqual([5, 6]);
    expect(cols.casual_max_per_year).toBeNull();
    expect(planOverrides(cols)).toEqual({ attendance: true, penalties: false, leave: false });
  });
  it("the wizard saves and re-opens a plan's own leave rules", () => {
    const d = emptyDraft(2, company);
    d.name = "الإدارة";
    d.overrides.leave = true;
    d.rules = { ...d.rules, annual_max_days_per_request: 1 };
    const row = draftToPlanRow(d, "t1");
    expect(row).toMatchObject({ annual_max_days_per_request: 1, weekend_days: null });
    const again = planToDraft(row, [], company);
    expect(again.overrides.leave).toBe(true);
    expect(again.rules.annual_max_days_per_request).toBe(1);
    expect(validateStep({ ...again, rules: { ...again.rules, casual_max_consecutive: 9 } }, 7).length).toBeGreaterThan(0);
  });
});
