export type PlanTrack = "attendance" | "full";
export type PlanTierSize = 20 | 50 | 150;

export const TRIAL_COMPANIES_LIMIT = 10;
export const INCLUDED_FIELD_REPS = 5;
export const FIELD_REP_PRICE = 30;
export const ANNUAL_BILLABLE_MONTHS = 10;

export const PLAN_TIERS: Record<PlanTrack, readonly { maxEmployees: PlanTierSize; monthly: number }[]> = {
  attendance: [
    { maxEmployees: 20, monthly: 299 },
    { maxEmployees: 50, monthly: 599 },
    { maxEmployees: 150, monthly: 1200 },
  ],
  full: [
    { maxEmployees: 20, monthly: 500 },
    { maxEmployees: 50, monthly: 1000 },
    { maxEmployees: 150, monthly: 2000 },
  ],
} as const;

export const PLAN_FEATURES = {
  attendance: { attendanceReports: true, selfie: true, fixedGps: true, payroll: false, employeeRequests: false, includedField: true },
  full: { attendanceReports: true, selfie: true, fixedGps: true, payroll: true, employeeRequests: true, includedField: true },
} as const;

export type PlanEstimateInput = { track: PlanTrack; tier: PlanTierSize; fieldReps: number };
const whole = (value: number) => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));

export function getTierMonthlyPrice(track: PlanTrack, tier: PlanTierSize): number {
  const match = PLAN_TIERS[track].find((t) => t.maxEmployees === tier);
  return match ? match.monthly : PLAN_TIERS[track][0]!.monthly;
}

/** Public company-level estimate: base tier + 30 EGP per field rep beyond the first 5 included. */
export function estimatePlanCost(input: PlanEstimateInput) {
  const baseMonthly = getTierMonthlyPrice(input.track, input.tier);
  const fieldReps = whole(input.fieldReps);
  const billableFieldReps = Math.max(0, fieldReps - INCLUDED_FIELD_REPS);
  const fieldMonthly = billableFieldReps * FIELD_REP_PRICE;
  const monthly = baseMonthly + fieldMonthly;
  const yearly = monthly * ANNUAL_BILLABLE_MONTHS;
  const yearlySavings = monthly * (12 - ANNUAL_BILLABLE_MONTHS);
  return {
    track: input.track,
    tier: input.tier,
    baseMonthly,
    fieldReps,
    includedFieldReps: Math.min(fieldReps, INCLUDED_FIELD_REPS),
    billableFieldReps,
    fieldMonthly,
    monthly,
    yearly,
    yearlySavings,
  };
}
