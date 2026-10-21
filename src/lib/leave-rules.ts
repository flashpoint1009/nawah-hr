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

/** Annual entitlement on a given date: 0 before 6 months of service, 21 days, 30 after 10 years. */
export function annualEntitlement(hireDate: string, onDate: string): number {
  if (onDate < addMonths(hireDate, 6)) return 0;
  if (onDate >= addMonths(hireDate, 120)) return 30;
  return 21;
}

/** Requested days beyond the remaining balance become unpaid. */
export function splitAnnualLeave(requestedDays: number, balance: number) {
  const paid = Math.max(0, Math.min(requestedDays, balance));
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
