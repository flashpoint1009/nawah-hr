export const PRICE_PER_EMPLOYEE_DAY = 1;
export const DAYS_PER_MONTH = 30;
export const MONTHLY_PRICES = { attendance: 30, location: 50, fieldAddOn: 100 } as const;

export const PLAN_FEATURES = {
  attendance: { attendanceReports: true, selfie: true, fixedGps: false, payroll: false, employeeRequests: false, field: false },
  location: { attendanceReports: true, selfie: true, fixedGps: true, payroll: true, employeeRequests: true, field: false },
  field: { attendanceReports: true, selfie: true, fixedGps: true, payroll: true, employeeRequests: true, field: true },
} as const;

export type PlanCounts = { attendance: number; location: number; field: number };
const count = (value: number) => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));

// Public estimate only: categories are mutually exclusive, not subscription entitlements.
export function estimateMixedCost(input: PlanCounts) {
  const counts = { attendance: count(input.attendance), location: count(input.location), field: count(input.field) };
  const breakdown = {
    attendance: counts.attendance * MONTHLY_PRICES.attendance,
    location: counts.location * MONTHLY_PRICES.location,
    field: counts.field * (MONTHLY_PRICES.location + MONTHLY_PRICES.fieldAddOn),
  };
  return { counts, breakdown, employees: counts.attendance + counts.location + counts.field, monthly: breakdown.attendance + breakdown.location + breakdown.field };
}

export function estimateCost(employees: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(employees) ? employees : 0));
  const monthly = n * PRICE_PER_EMPLOYEE_DAY * DAYS_PER_MONTH;
  return { employees: n, daily: n * PRICE_PER_EMPLOYEE_DAY, monthly, yearly: monthly * 12 };
}
