import { describe, expect, it } from "vitest";
import { calculateEndOfServiceEgypt, calculateMonthlyIncomeTax, calculateSocialInsurance } from "../egypt-statutory";
import { capOvertimeMinutes, evaluateForgottenPunch, normalizeShiftDate } from "../shift-normalize";
import { annualAccrued, annualEligibility, annualMonthAllowed, nextClearanceStep, splitAnnualLeave, validateCasualLeave } from "../leave-rules";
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
  it("no paid annual leave before 6 months of service", () => {
    expect(annualAccrued("2026-01-15", "2026-07-14")).toBe(0);
    expect(annualEligibility("2026-01-15")).toBe("2026-07-15");
  });
  it("accrues 1.75 days per month, inside the current year only", () => {
    expect(annualAccrued("2026-01-15", "2026-07-20")).toBe(1.75); // eligibility month credited
    expect(annualAccrued("2026-01-15", "2026-09-01")).toBe(5.25); // 3 months
    expect(annualAccrued("2020-01-01", "2026-10-22")).toBe(10 * 1.75); // Jan..Oct of 2026 only
    expect(annualAccrued("2020-01-01", "2026-12-31")).toBe(21);
    expect(annualAccrued("2020-01-01", "2027-01-05")).toBe(1.75); // balance resets on 1 January
  });
  it("monthly request limit is 2 days", () => {
    expect(annualMonthAllowed(0, 2)).toBe(true);
    expect(annualMonthAllowed(1, 2)).toBe(false);
    expect(annualMonthAllowed(1.5, 0.5)).toBe(true);
  });
  it("borrows up to 2 days negative; beyond the break-even point days are unpaid", () => {
    expect(splitAnnualLeave(2, 0.5)).toEqual({ paidDays: 2, unpaidDays: 0 }); // balance → -1.5
    expect(splitAnnualLeave(3, 0)).toEqual({ paidDays: 2, unpaidDays: 1 }); // borrow limit reached
    expect(splitAnnualLeave(2, -2)).toEqual({ paidDays: 0, unpaidDays: 2 }); // already at break-even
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
