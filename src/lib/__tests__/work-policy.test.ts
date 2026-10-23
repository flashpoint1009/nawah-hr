import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY } from "../company-policy";
import { effectivePolicy, resolveWorkPolicyId } from "../work-policy";

const depts = [
  { id: "admin", parent_id: null, work_policy_id: "fri-sat" },
  { id: "admin-it", parent_id: "admin", work_policy_id: null },
  { id: "sales", parent_id: null, work_policy_id: null },
];
const sites = [{ id: "factory", work_policy_id: "factory-policy" }, { id: "hq", work_policy_id: null }];

describe("work policies per department / branch / employee", () => {
  it("administration gets Friday + Saturday, sub-departments follow it", () => {
    expect(resolveWorkPolicyId({ department_id: "admin" }, depts, sites)).toBe("fri-sat");
    expect(resolveWorkPolicyId({ department_id: "admin-it", site_id: "hq" }, depts, sites)).toBe("fri-sat");
  });
  it("sales with no policy uses the branch, then the company settings", () => {
    expect(resolveWorkPolicyId({ department_id: "sales", site_id: "factory" }, depts, sites)).toBe("factory-policy");
    expect(resolveWorkPolicyId({ department_id: "sales", site_id: "hq" }, depts, sites)).toBeNull();
  });
  it("an employee's own policy beats the department", () => {
    expect(resolveWorkPolicyId({ work_policy_id: "special", department_id: "admin" }, depts, sites)).toBe("special");
  });
  it("the policy changes weekend and leave rules but not the payroll cycle", () => {
    const company = { ...DEFAULT_POLICY, cycle_start_day: 25, default_shift_id: "s1" };
    const p = effectivePolicy(company, { weekend_days: [5, 6], casual_max_per_year: 7, default_shift_id: null });
    expect(p.weekend_days).toEqual([5, 6]);
    expect(p.casual_max_per_year).toBe(7);
    expect(p.cycle_start_day).toBe(25);
    expect(p.default_shift_id).toBe("s1");
    expect(effectivePolicy(company, null).weekend_days).toEqual([5]);
  });
});
