/** Attendance / penalty / leave rules inside a pay plan. Pure — mirrors effective_settings in the database. */
import { normalizePolicy, type CompanyPolicy } from "./company-policy";

/** Rule groups a plan can set for its employees; anything not set follows the company settings. */
export const PLAN_RULE_GROUPS = {
  attendance: ["weekend_days", "unrecorded_day_unpaid", "late_grace_mode", "late_monthly_grace_minutes", "early_leave_mode", "default_shift_id"],
  penalties: ["late_deduction_method", "late_tiers", "free_forgotten_punches", "forgotten_punch_penalty_days"],
  leave: [
    "annual_eligibility_months", "annual_monthly_accrual", "annual_monthly_limit", "annual_borrow_limit",
    "annual_min_days_per_request", "annual_max_days_per_request", "annual_notice_days",
    "casual_max_consecutive", "casual_max_per_year", "casual_auto_approve",
  ],
} as const satisfies Record<string, readonly (keyof CompanyPolicy)[]>;
export type PlanRuleGroup = keyof typeof PLAN_RULE_GROUPS;
export type PlanRuleKey = (typeof PLAN_RULE_GROUPS)[PlanRuleGroup][number];
export const PLAN_RULE_KEYS = Object.values(PLAN_RULE_GROUPS).flat() as PlanRuleKey[];
export type PlanOverrides = Record<PlanRuleGroup, boolean>;
type RuleRow = Partial<Record<PlanRuleKey, unknown>>;

/** Company rules with the plan's own rules on top (null in the plan = same as the company). */
export function effectivePolicy(company: CompanyPolicy, plan: RuleRow | null | undefined): CompanyPolicy {
  if (!plan) return company;
  const set: Record<string, unknown> = {};
  for (const k of PLAN_RULE_KEYS) if (plan[k] !== null && plan[k] !== undefined) set[k] = plan[k];
  return { ...company, ...normalizePolicy({ ...company, ...set }), cycle_start_day: company.cycle_start_day, salary_day_divisor: company.salary_day_divisor, work_hours_per_day: company.work_hours_per_day };
}

/** Which groups the plan sets itself. */
export function planOverrides(plan: RuleRow | null | undefined): PlanOverrides {
  const has = (g: PlanRuleGroup) => PLAN_RULE_GROUPS[g].some((k) => k !== "default_shift_id" && plan?.[k] !== null && plan?.[k] !== undefined);
  return { attendance: has("attendance"), penalties: has("penalties"), leave: has("leave") };
}

/** Plan columns to save: the group's values when the plan sets it, otherwise null (follow the company). */
export function planRuleColumns(rules: CompanyPolicy, overrides: PlanOverrides) {
  const out = {} as Record<PlanRuleKey, unknown>;
  for (const g of Object.keys(PLAN_RULE_GROUPS) as PlanRuleGroup[]) {
    for (const k of PLAN_RULE_GROUPS[g]) out[k] = overrides[g] ? rules[k] : null;
  }
  return out;
}
