import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, forgottenPunchPenalty, normalizePolicy, validatePolicy } from "../company-policy";
import { annualAccrued, splitAnnualLeave, validateCasualLeave } from "../leave-rules";
import { computePayrollEntry } from "../payroll-engine";
import { leaveBalances } from "../portal-rules";

describe("company policy", () => {
  it("defaults keep the agreed rules: Friday off, 2 free forgotten punches, 6 months, 1.75/month, ÷30", () => {
    const p = normalizePolicy(null);
    expect(p.weekend_days).toEqual([5]);
    expect(p.free_forgotten_punches).toBe(2);
    expect(p.annual_eligibility_months).toBe(6);
    expect(p.annual_monthly_accrual).toBe(1.75);
    expect(p.casual_max_per_year).toBe(6);
    expect(p.salary_day_divisor).toBe(30);
    expect(validatePolicy(p)).toEqual([]);
  });

  it("attendance start date is optional and only accepts a real ISO date", () => {
    expect(normalizePolicy(null).attendance_start_date).toBeNull();
    expect(normalizePolicy({ attendance_start_date: "2026-12-19" }).attendance_start_date).toBe("2026-12-19");
    expect(normalizePolicy({ attendance_start_date: "19/12/2026" }).attendance_start_date).toBeNull();
    expect(normalizePolicy({ attendance_start_date: "" }).attendance_start_date).toBeNull();
    expect(validatePolicy({ ...DEFAULT_POLICY, attendance_start_date: "2026-12-19" })).toEqual([]);
  });

  it("third forgotten punch costs the penalty, first two are free", () => {
    expect(forgottenPunchPenalty(2, DEFAULT_POLICY)).toBe(0);
    expect(forgottenPunchPenalty(3, DEFAULT_POLICY)).toBe(1);
    expect(forgottenPunchPenalty(4, { free_forgotten_punches: 3, forgotten_punch_penalty_days: 0.5 })).toBe(0.5);
  });

  it("rejects out-of-range values like the database check", () => {
    expect(validatePolicy({ ...DEFAULT_POLICY, salary_day_divisor: 40 })).toHaveLength(1);
    expect(validatePolicy({ ...DEFAULT_POLICY, cycle_start_day: 29 })).toHaveLength(1);
    expect(validatePolicy({ ...DEFAULT_POLICY, casual_max_consecutive: 7, casual_max_per_year: 5 }).length).toBeGreaterThan(0);
  });

  it("company leave rules change accrual, borrowing and casual limits", () => {
    expect(annualAccrued("2025-01-10", "2025-06-15", { annual_eligibility_months: 3, annual_monthly_accrual: 2 })).toBe(6);
    expect(annualAccrued("2025-01-10", "2025-06-15")).toBe(0);
    expect(splitAnnualLeave(5, 0, 4)).toEqual({ paidDays: 4, unpaidDays: 1 });
    expect(validateCasualLeave(3, 0, 3, 10)).toBeNull();
    expect(validateCasualLeave(3, 0)).not.toBeNull();
    expect(leaveBalances("2020-01-01", [], "2026-10-01", { casual_max_per_year: 7 }).casual.total).toBe(7);
  });

  it("day value follows the company divisor", () => {
    const base = { baseSalary: 2600, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, unpaidDays: 1, plan: { income_tax_enabled: false } };
    expect(computePayrollEntry(base).absence_deductions).toBe(86.67);
    expect(computePayrollEntry({ ...base, daysPerMonth: 26 }).absence_deductions).toBe(100);
  });
});
