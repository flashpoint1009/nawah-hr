/**
 * Pay plan wizard: 5-step draft model + live preview. Pure — no React/DOM/DB.
 * Steps: 1) pay basis  2) allowances  3) deductions  4) attendance calculations  5) overtime.
 */
import { computePayrollEntry, type PayrollInput } from "./payroll-engine";
import { planItemTotals, type PayPlanItem } from "./pay-plan-rules";

export type WizardDraft = {
  name: string;
  plan_no: number;
  pay_basis: "attendance" | "monthly" | "hourly";
  social_insurance_enabled: boolean;
  medical_insurance_enabled: boolean;
  income_tax_enabled: boolean;
  allowances: PayPlanItem[];
  deductions: PayPlanItem[];
  attendance_exempt: boolean;
  monthly_late_grace_minutes: number;
  late_permissions_per_month: number | null;
  late_deduction_enabled: boolean;
  late_deduction_multiplier: number;
  absence_deduction_multiplier: number;
  heavy_late_enabled: boolean;
  heavy_late_threshold_minutes: number;
  heavy_late_unapproved_penalty: number;
  overtime_early: boolean;
  overtime_after: boolean;
  overtime_rate: number;
  overtime_night_rate: number;
};

export const WIZARD_STEPS = ["أساس الدفع", "البدلات", "الخصومات", "الحسابات", "الوقت الإضافي"] as const;

export function emptyDraft(nextPlanNo: number): WizardDraft {
  return {
    name: "",
    plan_no: nextPlanNo,
    pay_basis: "attendance",
    social_insurance_enabled: true,
    medical_insurance_enabled: false,
    income_tax_enabled: true,
    allowances: [],
    deductions: [],
    attendance_exempt: false,
    monthly_late_grace_minutes: 60,
    late_permissions_per_month: null,
    late_deduction_enabled: true,
    late_deduction_multiplier: 1,
    absence_deduction_multiplier: 1,
    heavy_late_enabled: false,
    heavy_late_threshold_minutes: 120,
    heavy_late_unapproved_penalty: 0,
    overtime_early: false,
    overtime_after: true,
    overtime_rate: 1.35,
    overtime_night_rate: 1.7,
  };
}

/** Errors per step (0-based). Step 0 is the only blocking one; items need a label and a positive amount. */
export function validateStep(draft: WizardDraft, step: number): string[] {
  const errors: string[] = [];
  if (step === 0) {
    if (!draft.name.trim()) errors.push("اسم الخطة مطلوب");
    if (!Number.isInteger(draft.plan_no) || draft.plan_no < 1) errors.push("رقم الخطة يجب أن يكون عدداً صحيحاً موجباً");
  }
  if (step === 1 || step === 2) {
    const items = step === 1 ? draft.allowances : draft.deductions;
    items.forEach((it, i) => {
      if (!it.label.trim()) errors.push(`البند ${i + 1}: الاسم مطلوب`);
      if (!(Number(it.amount) > 0)) errors.push(`البند ${i + 1}: القيمة يجب أن تكون أكبر من صفر`);
    });
  }
  if (step === 3) {
    if (draft.monthly_late_grace_minutes < 0) errors.push("سماح التأخير لا يمكن أن يكون سالباً");
    if (draft.heavy_late_enabled && draft.heavy_late_threshold_minutes < 1) errors.push("حد التأخير الجسيم يجب أن يكون دقيقة على الأقل");
  }
  if (step === 4) {
    if (draft.overtime_rate <= 0) errors.push("معامل الإضافي يجب أن يكون أكبر من صفر");
  }
  return errors;
}

/** Payload for the hr_pay_plans table; allowance/deduction lines stay in the draft (preview only). */
export function draftToPlanRow(draft: WizardDraft, tenantId: string) {
  return {
    tenant_id: tenantId,
    plan_no: draft.plan_no,
    name: draft.name.trim(),
    pay_basis: draft.pay_basis,
    social_insurance_enabled: draft.social_insurance_enabled,
    medical_insurance_enabled: draft.medical_insurance_enabled,
    income_tax_enabled: draft.income_tax_enabled,
    attendance_exempt: draft.attendance_exempt,
    monthly_late_grace_minutes: draft.monthly_late_grace_minutes,
    late_permissions_per_month: draft.late_permissions_per_month,
    late_deduction_enabled: draft.late_deduction_enabled,
    late_deduction_multiplier: draft.late_deduction_multiplier,
    absence_deduction_multiplier: draft.absence_deduction_multiplier,
    heavy_late_enabled: draft.heavy_late_enabled,
    heavy_late_threshold_minutes: draft.heavy_late_threshold_minutes,
    heavy_late_unapproved_penalty: draft.heavy_late_unapproved_penalty,
    overtime_early: draft.overtime_early,
    overtime_after: draft.overtime_after,
    overtime_rate: draft.overtime_rate,
    overtime_night_rate: draft.overtime_night_rate,
  };
}

export type PreviewSample = {
  baseSalary: number;
  absentDays: number;
  lateMinutes: number;
  overtimeMinutes: number;
};

/** Live preview: run the real payroll engine with the draft's rules plus the item lines. */
export function previewPayslip(draft: WizardDraft, sample: PreviewSample) {
  const engine = computePayrollEntry({
    baseSalary: sample.baseSalary,
    nonTaxableSalary: 0,
    insuranceWage: sample.baseSalary,
    absentDays: sample.absentDays,
    unpaidLeaveDays: 0,
    penaltyDays: 0,
    lateMinutes: sample.lateMinutes,
    overtimeMinutes: sample.overtimeMinutes,
    advanceDue: 0,
    plan: {
      overtime_rate: draft.overtime_rate,
      absence_deduction_multiplier: draft.absence_deduction_multiplier,
      late_deduction_enabled: draft.late_deduction_enabled,
      late_deduction_multiplier: draft.late_deduction_multiplier,
      monthly_late_grace_minutes: draft.monthly_late_grace_minutes,
      attendance_exempt: draft.attendance_exempt,
      social_insurance_enabled: draft.social_insurance_enabled,
      income_tax_enabled: draft.income_tax_enabled,
    } satisfies Partial<PayrollInput["plan"]>,
  });
  const items = planItemTotals([...draft.allowances, ...draft.deductions], sample.baseSalary);
  const net = Math.round((engine.net_salary + items.earnings - items.deductions) * 100) / 100;
  return { engine, items, net };
}
