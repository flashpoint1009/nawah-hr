/** Leave rules (mirrors the database triggers so the UI can preview results). Pure. */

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
export function annualEligibility(hireDate: string): string {
  return addMonths(hireDate, 6);
}

/**
 * Days accrued by `asOf`: 1.75 per month since eligibility, cumulative — a negative
 * balance carries into the next month instead of resetting with the calendar year.
 */
export function annualAccrued(hireDate: string, asOf: string): number {
  const eligible = annualEligibility(hireDate);
  if (asOf < eligible) return 0;
  const [y1, m1] = eligible.split("-").map(Number) as [number, number];
  const [y2, m2] = asOf.split("-").map(Number) as [number, number];
  const months = (y2 - y1) * 12 + (m2 - m1) + 1; // current month is credited
  return months * ANNUAL_MONTHLY_ACCRUAL;
}

/** True when the month's reserved annual days (approved + pending + this request) stay within the limit. */
export function annualMonthAllowed(alreadyReserved: number, requested: number): boolean {
  return requested > 0 && alreadyReserved + requested <= ANNUAL_MONTHLY_LIMIT;
}

/**
 * Split a request into paid/unpaid days. The balance may be borrowed down to
 * -ANNUAL_BORROW_LIMIT; once that break-even point is reached, the rest is unpaid
 * and deducted from salary.
 */
export function splitAnnualLeave(requestedDays: number, balance: number) {
  const paid = Math.max(0, Math.min(requestedDays, balance + ANNUAL_BORROW_LIMIT));
  return { paidDays: paid, unpaidDays: requestedDays - paid };
}

export function validateCasualLeave(requestedDays: number, usedThisYear: number): string | null {
  if (requestedDays > CASUAL_MAX_CONSECUTIVE) return "الإجازة العارضة يومان متتاليان كحد أقصى";
  if (usedThisYear + requestedDays > CASUAL_MAX_PER_YEAR) return "تم تجاوز الحد السنوي للإجازة العارضة (6 أيام)";
  return null;
}

export const CLEARANCE_STEPS = [
  { key: "manager", label: "المدير المباشر" },
  { key: "assets", label: "العهد" },
  { key: "it", label: "تقنية المعلومات" },
  { key: "hr", label: "الموارد البشرية" },
  { key: "finance", label: "الحسابات" },
] as const;

/** The step that may be decided next: the first non-approved step, unless something was rejected. */
export function nextClearanceStep(steps: { step_order: number; status: string }[]): number | null {
  const sorted = [...steps].sort((a, b) => a.step_order - b.step_order);
  if (sorted.some((s) => s.status === "rejected")) return null;
  return sorted.find((s) => s.status !== "approved")?.step_order ?? null;
}
