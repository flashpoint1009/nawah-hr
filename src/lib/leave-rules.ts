/** Leave rules (mirrors the database triggers so the UI can preview results). Pure. */
import type { CompanyPolicy } from "./company-policy";
type LeavePolicy = Pick<CompanyPolicy, "annual_eligibility_months" | "annual_monthly_accrual" | "annual_monthly_limit" | "annual_borrow_limit" | "casual_max_consecutive" | "casual_max_per_year">;

export const CASUAL_MAX_CONSECUTIVE = 2;
export const CASUAL_MAX_PER_YEAR = 6;

export function daysInclusive(start: string, end: string): number {
  const a = Date.parse(start + "T00:00:00Z");
  const b = Date.parse(end + "T00:00:00Z");
  return Math.round((b - a) / 86400000) + 1;
}

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1 + months, d)).toISOString().slice(0, 10);
}

/** Annual leave accrual: 1.75 days per month after 6 months of service. */
export const ANNUAL_MONTHLY_ACCRUAL = 1.75;
/** Max annual-leave days that can be reserved in one calendar month. */
export const ANNUAL_MONTHLY_LIMIT = 2;
/** How far the balance may go negative (borrowed against future accrual) before days turn unpaid. */
export const ANNUAL_BORROW_LIMIT = 2;

/** First date the employee is eligible for paid annual leave (hire + 6 months). */
export function annualEligibility(hireDate: string, months = 6): string {
  return addMonths(hireDate, months);
}

/**
 * Days accrued by `asOf` counted inside the calendar year of `asOf` only:
 * 1.75 per elapsed month of that year (credited from eligibility for first-year
 * employees), and the balance resets to zero on 1 January.
 */
export function annualAccrued(hireDate: string, asOf: string, policy?: Partial<LeavePolicy>): number {
  const eligible = annualEligibility(hireDate, policy?.annual_eligibility_months ?? 6);
  if (asOf < eligible) return 0;
  const yearStart = asOf.slice(0, 4) + "-01-01";
  const from = eligible > yearStart ? eligible : yearStart;
  const [y1, m1] = from.split("-").map(Number) as [number, number];
  const [y2, m2] = asOf.split("-").map(Number) as [number, number];
  const months = Math.min(12, (y2 - y1) * 12 + (m2 - m1) + 1); // current month is credited
  return months * (policy?.annual_monthly_accrual ?? ANNUAL_MONTHLY_ACCRUAL);
}

/** True when the month's reserved annual days (approved + pending + this request) stay within the limit. */
export function annualMonthAllowed(alreadyReserved: number, requested: number, limit = ANNUAL_MONTHLY_LIMIT): boolean {
  return requested > 0 && alreadyReserved + requested <= limit;
}

/**
 * Split a request into paid/unpaid days. The balance may be borrowed down to
 * -ANNUAL_BORROW_LIMIT; once that break-even point is reached, the rest is unpaid
 * and deducted from salary.
 */
export function splitAnnualLeave(requestedDays: number, balance: number, borrowLimit = ANNUAL_BORROW_LIMIT) {
  const paid = Math.max(0, Math.min(requestedDays, balance + borrowLimit));
  return { paidDays: paid, unpaidDays: requestedDays - paid };
}

export function validateCasualLeave(requestedDays: number, usedThisYear: number, maxConsecutive = CASUAL_MAX_CONSECUTIVE, maxPerYear = CASUAL_MAX_PER_YEAR): string | null {
  if (requestedDays > maxConsecutive) return maxConsecutive === 2 ? "الإجازة العارضة يومان متتاليان كحد أقصى" : `الإجازة العارضة ${maxConsecutive} أيام متتالية كحد أقصى`;
  if (usedThisYear + requestedDays > maxPerYear) return `تم تجاوز الحد السنوي للإجازة العارضة (${maxPerYear} أيام)`;
  return null;
}

export const CLEARANCE_STEPS = [
  { key: "manager", label: "المدير المباشر" },
  { key: "sales", label: "إدارة المبيعات" },
  { key: "fleet", label: "إدارة الحركة" },
  { key: "assets", label: "العهد" },
  { key: "it", label: "تقنية المعلومات" },
  { key: "finance", label: "الحسابات" },
  { key: "hr", label: "الموارد البشرية" },
] as const;

/** The step that may be decided next: the first non-approved step, unless something was rejected. */
export function nextClearanceStep(steps: { step_order: number; status: string }[]): number | null {
  const sorted = [...steps].sort((a, b) => a.step_order - b.step_order);
  if (sorted.some((s) => s.status === "rejected")) return null;
  return sorted.find((s) => s.status !== "approved")?.step_order ?? null;
}

/** Company request rules for annual leave (mirrors leave_before_insert); HR back-dated corrections skip them. */
export function validateAnnualRequest(
  days: number,
  startDate: string,
  today: string,
  p: Pick<CompanyPolicy, "annual_min_days_per_request" | "annual_max_days_per_request" | "annual_notice_days">,
): string | null {
  if (days < p.annual_min_days_per_request) return `الإجازة الاعتيادية لا تقل عن ${p.annual_min_days_per_request} يوم في الطلب الواحد`;
  if (p.annual_max_days_per_request > 0 && days > p.annual_max_days_per_request) return `الإجازة الاعتيادية لا تزيد عن ${p.annual_max_days_per_request} يوم في الطلب الواحد`;
  if (p.annual_notice_days > 0 && daysInclusive(today, startDate) - 1 < p.annual_notice_days) return `الإجازة الاعتيادية تُطلب قبل موعدها بـ ${p.annual_notice_days} يوم على الأقل`;
  return null;
}
