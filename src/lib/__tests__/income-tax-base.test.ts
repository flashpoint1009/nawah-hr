import { describe, expect, it } from "vitest";
import { calculateMonthlyIncomeTax } from "../egypt-statutory";
import { computePayrollEntry } from "../payroll-engine";

// Emad, code 312: basic 9,500 + non-taxable 5,500; one absent day (500); 283 chargeable late minutes (294.79).
const emad = {
  baseSalary: 9500, nonTaxableSalary: 5500, insuranceWage: 7307.73,
  absentDays: 1, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0,
  lateCharge: { minutes: 283, tierDays: 0 },
  plan: { income_tax_enabled: true, social_insurance_enabled: true },
};

describe("income tax base: basic carries only its share of deductions", () => {
  it("code 312: taxable basic 8,996.63, annual base 78,313.36, monthly tax 451.06", () => {
    const e = computePayrollEntry(emad);
    expect(e.absence_deductions).toBe(500);
    expect(e.late_deductions).toBe(294.79);
    expect(e.social_insurance_emp).toBe(803.85);
    const taxableMonthly = 9500 - (794.79 * 9500) / 15000;
    expect(Math.round(taxableMonthly * 100) / 100).toBe(8996.63);
    expect(Math.round((8996.63 * 12 - 803.85 * 12 - 20000) * 100) / 100).toBe(78313.36);
    expect(e.income_tax).toBe(451.06);
  });

  it("with no absence or lateness the tax stays on the full basic", () => {
    const e = computePayrollEntry({ ...emad, absentDays: 0, lateCharge: null });
    expect(e.income_tax).toBe(calculateMonthlyIncomeTax(9500 * 12, 803.85 * 12));
  });

  it("zero gross uses a share of 1 and never goes negative", () => {
    const e = computePayrollEntry({ ...emad, baseSalary: 0, nonTaxableSalary: 0, insuranceWage: 0 });
    expect(e.income_tax).toBe(0);
  });
});
