/** Named work policies (weekend, lateness, penalties, leave) per department / branch / employee. Pure — mirrors employee_work_policy_id + effective_settings in the database. */
import { normalizePolicy, type CompanyPolicy } from "./company-policy";

/** Rules a work policy can change; payroll cycle, day divisor and hours stay company-wide. */
export const WORK_POLICY_KEYS = [
  "weekend_days", "unrecorded_day_unpaid", "late_grace_mode", "late_monthly_grace_minutes", "early_leave_mode",
  "late_deduction_method", "late_tiers", "default_shift_id", "free_forgotten_punches", "forgotten_punch_penalty_days",
  "annual_eligibility_months", "annual_monthly_accrual", "annual_monthly_limit", "annual_borrow_limit",
  "annual_min_days_per_request", "annual_max_days_per_request", "annual_notice_days",
  "casual_max_consecutive", "casual_max_per_year", "casual_auto_approve",
] as const satisfies readonly (keyof CompanyPolicy)[];
export type WorkPolicyKey = (typeof WORK_POLICY_KEYS)[number];

type Emp = { work_policy_id?: string | null; department_id?: string | null; site_id?: string | null };
type Dept = { id: string; parent_id: string | null; work_policy_id?: string | null };
type Site = { id: string; work_policy_id?: string | null };

/** Priority: the employee's own link, then the nearest department up the tree, then the branch; null = company settings. */
export function resolveWorkPolicyId(emp: Emp | null | undefined, depts: Dept[], sites: Site[]): string | null {
  if (!emp) return null;
  if (emp.work_policy_id) return emp.work_policy_id;
  const byId = new Map(depts.map((d) => [d.id, d]));
  let cur = emp.department_id ? byId.get(emp.department_id) : undefined;
  for (let depth = 0; cur && depth <= 20; depth++) {
    if (cur.work_policy_id) return cur.work_policy_id;
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return sites.find((s) => s.id === emp.site_id)?.work_policy_id ?? null;
}

/** Company policy with a work policy row applied on top (its default shift falls back to the company one). */
export function effectivePolicy(company: CompanyPolicy, row: Partial<Record<WorkPolicyKey, unknown>> | null | undefined): CompanyPolicy {
  if (!row) return company;
  const p = normalizePolicy({ ...company, ...row });
  const out = { ...company };
  for (const k of WORK_POLICY_KEYS) (out as Record<string, unknown>)[k] = p[k];
  out.default_shift_id = p.default_shift_id ?? company.default_shift_id;
  return out;
}

/** The rule fields of a policy, for saving a work policy row. */
export function pickWorkPolicyFields(p: CompanyPolicy) {
  const out = {} as { [K in WorkPolicyKey]: CompanyPolicy[K] };
  for (const k of WORK_POLICY_KEYS) (out as Record<string, unknown>)[k] = p[k];
  return out;
}
