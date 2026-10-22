import { describe, expect, it } from "vitest";
import { draftToPlanRow, emptyDraft, previewPayslip, validateStep, WIZARD_STEPS } from "../pay-plan-wizard";

describe("pay plan wizard", () => {
  it("has 5 steps in the reference order", () => {
    expect([...WIZARD_STEPS]).toEqual(["أساس الدفع", "البدلات", "الخصومات", "الحسابات", "الوقت الإضافي"]);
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
