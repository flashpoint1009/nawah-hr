export const PRICE_PER_EMPLOYEE_DAY = 1;
export const DAYS_PER_MONTH = 30;

export function estimateCost(employees: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(employees) ? employees : 0));
  const monthly = n * PRICE_PER_EMPLOYEE_DAY * DAYS_PER_MONTH;
  return { employees: n, daily: n * PRICE_PER_EMPLOYEE_DAY, monthly, yearly: monthly * 12 };
}
