import { describe, expect, it } from "vitest";
import { draftToPlanRow, emptyDraft, previewPayslip, validateStep, WIZARD_STEPS } from "../pay-plan-wizard";

describe("pay plan wizard", () => {
  it("has the 5 reference steps then the plan's own rules", () => {
    expect([...WIZARD_STEPS]).toEqual(["أساس الدفع", "البدلات", "الخصومات", "الحسابات", "الوقت الإضافي", "الحضور والراحة", "الجزاءات", "الإجازات"]);
  });

  it("step 0 requires a name and a positive integer plan number", () => {
    const d = emptyDraft(3);
    expect(validateStep(d, 0)).toContain("اسم الخطة مطلوب");
    d.name = "خطة التشغيل";
    d.plan_no = 0;
    expect(validateStep(d, 0)).toContain("رقم الخطة يجب أن يكون عدداً صحيحاً موجباً");
    d.plan_no = 3;
    expect(validateStep(d, 0)).toEqual([]);
  });

  it("item steps reject empty labels and non-positive amounts", () => {
    const d = emptyDraft(1);
    d.allowances.push({ kind: "earning", label: "", amount: 0, is_percent: false });
    expect(validateStep(d, 1).length).toBe(2);
    d.allowances[0] = { kind: "earning", label: "بدل مواصلات", amount: 300, is_percent: false };
    expect(validateStep(d, 1)).toEqual([]);
  });

  it("overtime step rejects a non-positive rate", () => {
    const d = emptyDraft(1);
    d.overtime_rate = 0;
    expect(validateStep(d, 4)).toContain("معامل الإضافي يجب أن يكون أكبر من صفر");
  });

  it("draftToPlanRow maps every persisted column and trims the name", () => {
    const d = emptyDraft(2);
    d.name = "  خطة الإدارة  ";
    d.heavy_late_enabled = true;
    const row = draftToPlanRow(d, "t1");
    expect(row).toMatchObject({ tenant_id: "t1", plan_no: 2, name: "خطة الإدارة", heavy_late_enabled: true, overtime_night_rate: 1.7 });
    expect(row).not.toHaveProperty("allowances");
  });

  it("preview adds allowances, subtracts deductions, and respects the late grace", () => {
    const d = emptyDraft(1);
    d.income_tax_enabled = false;
    d.social_insurance_enabled = false;
    d.monthly_late_grace_minutes = 60;
    d.allowances.push({ kind: "earning", label: "بدل", amount: 10, is_percent: true });
    d.deductions.push({ kind: "deduction", label: "سلفة ثابتة", amount: 100, is_percent: false });
    const p = previewPayslip(d, { baseSalary: 6000, absentDays: 0, lateMinutes: 60, overtimeMinutes: 0 });
    // grace absorbs all 60 late minutes → no late deduction
    expect(p.engine.late_deductions).toBe(0);
    expect(p.items.earnings).toBe(600);
    expect(p.items.deductions).toBe(100);
    // net = 6000 + 600 - 100 (martyrs and emergency funds are no longer deducted)
    expect(p.net).toBe(6500);
  });

  it("preview charges absence by the plan multiplier", () => {
    const d = emptyDraft(1);
    d.income_tax_enabled = false;
    d.social_insurance_enabled = false;
    d.absence_deduction_multiplier = 2;
    const p = previewPayslip(d, { baseSalary: 3000, absentDays: 1, lateMinutes: 0, overtimeMinutes: 0 });
    expect(p.engine.absence_deductions).toBe(200); // day=100 × 2
  });
});

import { planToDraft, draftToItemRows } from "../pay-plan-wizard";
import { computePayrollEntry, planMedicalInsurance } from "../payroll-engine";
import { departmentWithChildren } from "../pay-plan-rules";

describe("editing plans, medical insurance and linking", () => {
  it("a saved plan opens again in the wizard with its lines", () => {
    const d = planToDraft({ plan_no: 3, name: "إنتاج", overtime_rate: "1.5", medical_insurance_enabled: true, medical_insurance_amount: "150" },
      [{ kind: "earning", label: "مواصلات", amount: 300, is_percent: false }, { kind: "deduction", label: "زي", amount: 50, is_percent: false }]);
    expect(d).toMatchObject({ plan_no: 3, name: "إنتاج", overtime_rate: 1.5, medical_insurance_amount: 150 });
    expect(d.allowances).toHaveLength(1);
    expect(draftToItemRows(d, "p1").map((r) => r.kind)).toEqual(["earning", "deduction"]);
  });

  it("medical insurance reaches the salary: 150 fixed or 2% of 6000 = 120", () => {
    expect(planMedicalInsurance({ medical_insurance_enabled: true, medical_insurance_amount: 150 }, 6000)).toBe(150);
    expect(planMedicalInsurance({ medical_insurance_enabled: true, medical_insurance_amount: 2, medical_insurance_is_percent: true }, 6000)).toBe(120);
    expect(planMedicalInsurance({ medical_insurance_enabled: false, medical_insurance_amount: 150 }, 6000)).toBe(0);
    const e = computePayrollEntry({ baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, medicalInsurance: 150, planEarnings: 300, planDeductions: 50, plan: { income_tax_enabled: false } });
    expect(e).toMatchObject({ medical_insurance: 150, bonuses: 300, other_deductions: 50, net_salary: 6100 });
  });

  it("linking a department includes its sub-departments", () => {
    const depts = [{ id: "a", parent_id: null }, { id: "b", parent_id: "a" }, { id: "c", parent_id: "b" }, { id: "x", parent_id: null }];
    expect([...departmentWithChildren("a", depts)].sort()).toEqual(["a", "b", "c"]);
  });
});
