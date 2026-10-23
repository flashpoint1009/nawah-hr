import { describe, expect, it } from "vitest";
import { payslipExplain } from "../payslip-explain";
import type { SheetEntry } from "../payroll-sheet";

/** Emad (code 312): base 9,500 + non-taxable 5,500, 1 unpaid day, 283 charged late minutes, insurance 803.85, tax 451.06. */
const emad: SheetEntry = {
  user_id: "u1",
  base_salary: 9500, non_taxable_salary: 5500, gross_salary: 15000,
  overtime_earnings: 0, bonuses: 0,
  absence_deductions: 500, late_deductions: 294.79, penalty_deductions: 0,
  advance_deduction: 0, purchases_deduction: 0,
  social_insurance_emp: 803.85, social_insurance_comp: 1368.75, income_tax: 451.06,
  medical_insurance: 0, other_deductions: 0, net_salary: 12950.3,
  worked_days: 26, unpaid_days: 1, late_minutes: 403, early_leave_minutes: 0,
};

describe("payslipExplain", () => {
  it("explains Emad's slip with the real numbers", () => {
    const steps = payslipExplain(emad);
    const byLabel = new Map(steps.map((s) => [s.label, s]));

    expect(byLabel.get("المرتب الشهري الإجمالي")?.value).toBe(15000);
    expect(byLabel.get("قيمة اليوم")?.value).toBe(500);

    const absence = byLabel.get("خصم الأيام غير المدفوعة");
    expect(absence?.value).toBe(500);
    expect(absence?.formula).toContain("١");

    const late = byLabel.get("خصم التأخير والانصراف المبكر");
    expect(late?.value).toBe(294.79);
    // 294.79 ÷ (500 ÷ 480) = 283 charged minutes after the 120-minute monthly grace.
    expect(late?.formula).toContain("٢٨٣");

    expect(byLabel.get("حصة الموظف في التأمينات الاجتماعية")?.value).toBe(803.85);
    expect(byLabel.get("ضريبة كسب العمل")?.value).toBe(451.06);
    expect(byLabel.get("صافي الراتب")?.value).toBe(12950.3);
  });

  it("omits zero items and stays clean for a full-attendance month", () => {
    const clean: SheetEntry = {
      ...emad,
      absence_deductions: 0, late_deductions: 0, unpaid_days: 0, late_minutes: 0,
      net_salary: 15000 - 803.85 - 451.06,
    };
    const labels = payslipExplain(clean).map((s) => s.label);
    expect(labels).not.toContain("خصم الأيام غير المدفوعة");
    expect(labels).not.toContain("خصم التأخير والانصراف المبكر");
    expect(labels).toContain("ضريبة كسب العمل");
    expect(labels[labels.length - 1]).toBe("صافي الراتب");
  });

  it("returns no steps when the gross is zero", () => {
    expect(payslipExplain({ ...emad, gross_salary: 0 })).toEqual([]);
  });
});
