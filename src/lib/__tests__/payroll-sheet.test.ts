import { describe, expect, it } from "vitest";
import { bankCsv, reviewSheet, sheetRow, sheetTotals, type SheetEntry } from "../payroll-sheet";
import { computePayrollEntry } from "../payroll-engine";

const entry = (o: Partial<SheetEntry> = {}): SheetEntry => ({
  user_id: "u1", base_salary: 5000, non_taxable_salary: 1000, gross_salary: 6000, overtime_earnings: 200, bonuses: 0,
  absence_deductions: 400, late_deductions: 50, penalty_deductions: 100, advance_deduction: 500, purchases_deduction: 0,
  social_insurance_emp: 550, social_insurance_comp: 937.5, income_tax: 120, medical_insurance: 0, other_deductions: 0,
  net_salary: 4480, worked_days: 22, unpaid_days: 2, ...o,
});

describe("payroll sheet", () => {
  it("splits earnings and deductions like the Sales Navigator sheet, without martyrs/emergency funds", () => {
    const r = sheetRow(entry());
    expect([r.earnings, r.deductions, r.net]).toEqual([6200, 1720, 4480]);
  });

  it("the engine no longer deducts martyrs or emergency funds", () => {
    const e = computePayrollEntry({ baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, plan: { social_insurance_enabled: false, income_tax_enabled: false } });
    expect([e.martyrs_fund, e.emergency_fund, e.net_salary]).toEqual([0, 0, 6000]);
  });

  it("forgotten-punch penalties are their own column, not part of absence", () => {
    const e = computePayrollEntry({ baseSalary: 3000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 1, unpaidLeaveDays: 0, penaltyDays: 0.5, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, plan: { social_insurance_enabled: false, income_tax_enabled: false } });
    expect([e.absence_deductions, e.penalty_deductions, e.net_salary]).toEqual([100, 50, 2850]);
  });

  it("totals the summary cards", () => {
    expect(sheetTotals([entry(), entry({ gross_salary: 4000, net_salary: 3000 })])).toMatchObject({ gross: 10000, net: 7480, insEr: 1875 });
  });

  it("blocks approval on a negative net and warns on no attendance", () => {
    const issues = reviewSheet([entry({ net_salary: -10, absence_deductions: 7000 }), entry({ user_id: "u2", worked_days: 0, unpaid_days: 23 })], new Map());
    expect(issues.find((i) => i.user_id === "u1")?.severity).toBe("blocker");
    expect(issues.find((i) => i.user_id === "u2")?.message).toContain("23");
  });

  it("bank export lists only employees with an account, keeping long numbers as text", () => {
    const csv = bankCsv([{ code: "45", name: "أحمد", bank_account: "1192756210010201", net: 4480 }, { code: "46", name: "منى", bank_account: "", net: 100 }]);
    expect(csv.split("\n")).toEqual(["\ufeffكود الموظف,الاسم,رقم الحساب,الصافي", '45,أحمد,="1192756210010201",4480.00']);
  });
});
