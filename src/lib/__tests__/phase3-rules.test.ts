import { describe, expect, it } from "vitest";
import { calculateEndOfServiceEgypt, calculateMonthlyIncomeTax, calculateSocialInsurance } from "../egypt-statutory";
import { capOvertimeMinutes, evaluateForgottenPunch, normalizeShiftDate } from "../shift-normalize";
import { annualEntitlement, nextClearanceStep, splitAnnualLeave, validateCasualLeave } from "../leave-rules";
import { buildInstallments, computePayrollEntry } from "../payroll-engine";

describe("statutory", () => {
  it("bounds insurance wage between 2700 and 16700", () => {
    expect(calculateSocialInsurance(1000).boundedWage).toBe(2700);
    expect(calculateSocialInsurance(50000).boundedWage).toBe(16700);
    expect(calculateSocialInsurance(10000).employeeShare).toBe(1100);
    expect(calculateSocialInsurance(10000).employerShare).toBe(1875);
  });
  it("no tax under the exemption + first bracket", () => {
    expect(calculateMonthlyIncomeTax(60000, 0)).toBe(0);
  });
  it("taxes 10% band", () => {
    // 75000 - 20000 = 55000 → 15000 * 10% = 1500 / 12 = 125
    expect(calculateMonthlyIncomeTax(75000, 0)).toBe(125);
  });
  it("end of service: half month first 5 years, full after", () => {
    expect(calculateEndOfServiceEgypt(4, 10000)).toBe(20000);
    expect(calculateEndOfServiceEgypt(7, 10000)).toBe(45000);
  });
});

describe("shifts", () => {
  it("punch before 06:00 belongs to previous day", () => {
    expect(normalizeShiftDate("2026-03-01", "02:30")).toBe("2026-02-28");
    expect(normalizeShiftDate("2026-03-01", "06:00")).toBe("2026-03-01");
  });
  it("2 free forgotten punches, then 1 day", () => {
    expect(evaluateForgottenPunch(1).penaltyDays).toBe(0);
    expect(evaluateForgottenPunch(2).penaltyDays).toBe(1);
  });
  it("overtime capped at 21:00", () => {
    expect(capOvertimeMinutes("22:30", "16:30")).toBe(270);
  });
});

describe("leave", () => {
  it("no annual leave before 6 months", () => {
    expect(annualEntitlement("2026-01-15", "2026-07-14")).toBe(0);
    expect(annualEntitlement("2026-01-15", "2026-07-15")).toBe(21);
    expect(annualEntitlement("2010-01-01", "2026-01-01")).toBe(30);
  });
  it("3 days requested with 1 day balance → 1 paid, 2 unpaid", () => {
    expect(splitAnnualLeave(3, 1)).toEqual({ paidDays: 1, unpaidDays: 2 });
  });
  it("casual: max 2 consecutive and 6 per year", () => {
    expect(validateCasualLeave(3, 0)).not.toBeNull();
    expect(validateCasualLeave(2, 5)).not.toBeNull();
    expect(validateCasualLeave(2, 4)).toBeNull();
  });
  it("clearance goes in order and stops on rejection", () => {
    expect(nextClearanceStep([{ step_order: 1, status: "approved" }, { step_order: 2, status: "pending" }])).toBe(2);
    expect(nextClearanceStep([{ step_order: 1, status: "rejected" }, { step_order: 2, status: "pending" }])).toBeNull();
  });
});

describe("payroll", () => {
  it("gross = base + non-taxable; absence uses gross/30", () => {
    const e = computePayrollEntry({ baseSalary: 6000, nonTaxableSalary: 3000, insuranceWage: 0, absentDays: 1, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0 });
    expect(e.gross_salary).toBe(9000);
    expect(e.absence_deductions).toBe(300);
  });
  it("installments sum to total", () => {
    const rows = buildInstallments(1000, 3, "2026-11-01");
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(1000, 2);
    expect(rows[2]!.due_month).toBe("2027-01-01");
  });
});
