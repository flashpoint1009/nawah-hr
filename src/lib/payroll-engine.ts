/** Monthly payroll entry computation for one employee. Pure. */
import { calculateMonthlyIncomeTax, calculateSocialInsurance } from "./egypt-statutory";

export type PlanToggles = {
  overtime_rate: number;
  /** Multiplier for overtime worked on weekly rest days and official holidays. */
  overtime_rest_rate: number;
  absence_deduction_multiplier: number;
  late_deduction_enabled: boolean;
  late_deduction_multiplier: number;
  monthly_late_grace_minutes: number;
  attendance_exempt: boolean;
  social_insurance_enabled: boolean;
  income_tax_enabled: boolean;
};

export const DEFAULT_PLAN: PlanToggles = {
  overtime_rate: 1.35,
  overtime_rest_rate: 2,
  absence_deduction_multiplier: 1,
  late_deduction_enabled: true,
  late_deduction_multiplier: 1,
  monthly_late_grace_minutes: 60,
  attendance_exempt: false,
  social_insurance_enabled: true,
  income_tax_enabled: true,
};

export type PayrollInput = {
  baseSalary: number;
  nonTaxableSalary: number;
  insuranceWage: number;
  absentDays: number;
  unpaidLeaveDays: number;
  penaltyDays: number;
  lateMinutes: number;
  overtimeMinutes: number;
  /** Part of overtimeMinutes worked on rest days / official holidays — paid at overtime_rest_rate. */
  overtimeRestMinutes?: number;
  advanceDue: number;
  /** Attendance-based pay: cycle days with no record (or before hire) — one day value each, no penalty multiplier. */
  unpaidDays?: number;
  /** Company rule: day value = gross ÷ daysPerMonth (default 30), hour = day ÷ hoursPerDay (default 8). */
  daysPerMonth?: number;
  hoursPerDay?: number;
  /** Company lateness policy result (chargeableLateness): replaces lateMinutes − plan monthly grace. */
  lateCharge?: { minutes: number; tierDays: number } | null;
  /** Pay plan fixed lines (planItemTotals): allowances are added (taxable), deductions go to «خصومات أخرى». */
  planEarnings?: number;
  planDeductions?: number;
  /** Monthly medical insurance from the pay plan (planMedicalInsurance). */
  medicalInsurance?: number;
  plan?: Partial<PlanToggles> | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Egyptian practice: day = gross / 30, hour = day / 8. */
export const DAYS_PER_MONTH = 30;
export const HOURS_PER_DAY = 8;

export function computePayrollEntry(i: PayrollInput) {
  const p = { ...DEFAULT_PLAN, ...(i.plan ?? {}) };
  const gross = r2(i.baseSalary + i.nonTaxableSalary);
  const dayRate = gross / (i.daysPerMonth || DAYS_PER_MONTH);
  const minuteRate = dayRate / (i.hoursPerDay || HOURS_PER_DAY) / 60;

  const exempt = p.attendance_exempt;
  const absenceRaw = exempt ? 0 : i.absentDays * dayRate * p.absence_deduction_multiplier + (i.unpaidLeaveDays + (i.unpaidDays ?? 0)) * dayRate;
  const absence = r2(Math.min(gross, absenceRaw));
  // Forgotten-punch penalty days are shown separately as «جزاءات».
  const penalties = exempt ? 0 : r2(Math.min(gross - absence, i.penaltyDays * dayRate * p.absence_deduction_multiplier));
  const late = exempt || !p.late_deduction_enabled ? 0 : i.lateCharge
    ? r2(Math.min(gross - absence - penalties, i.lateCharge.minutes * minuteRate * p.late_deduction_multiplier + i.lateCharge.tierDays * dayRate))
    : r2(Math.max(0, i.lateMinutes - p.monthly_late_grace_minutes) * minuteRate * p.late_deduction_multiplier);
  const restOt = Math.min(i.overtimeMinutes, Math.max(0, i.overtimeRestMinutes ?? 0));
  const overtime = exempt ? 0 : r2((i.overtimeMinutes - restOt) * minuteRate * p.overtime_rate + restOt * minuteRate * p.overtime_rest_rate);

  const ins = p.social_insurance_enabled && i.insuranceWage > 0 ? calculateSocialInsurance(i.insuranceWage) : null;
  const insEmp = ins?.employeeShare ?? 0;
  const insComp = ins?.employerShare ?? 0;

  const bonuses = r2(Math.max(0, i.planEarnings ?? 0));
  const otherDed = r2(Math.max(0, i.planDeductions ?? 0));
  const medical = r2(Math.max(0, i.medicalInsurance ?? 0));
  // Tax is on the basic actually earned: absence/penalty/late deductions are split between basic and
  // non-taxable in proportion to gross, and only the basic's share reduces the taxable amount.
  const baseShare = gross > 0 ? i.baseSalary / gross : 1;
  const taxableMonthly = Math.max(0, i.baseSalary + bonuses + overtime - (absence + penalties + late) * baseShare);
  const tax = p.income_tax_enabled ? calculateMonthlyIncomeTax(taxableMonthly * 12, insEmp * 12) : 0;
  // Martyrs and emergency funds are not deducted (company decision); columns stay 0.
  const martyrs = 0;
  const emergency = 0;
  const advance = r2(i.advanceDue);

  const net = r2(gross + bonuses + overtime - absence - penalties - late - insEmp - tax - advance - medical - otherDed);
  return {
    base_salary: r2(i.baseSalary),
    non_taxable_salary: r2(i.nonTaxableSalary),
    gross_salary: gross,
    overtime_earnings: overtime,
    absence_deductions: absence,
    penalty_deductions: penalties,
    late_deductions: late,
    advance_deduction: advance,
    social_insurance_emp: insEmp,
    social_insurance_comp: insComp,
    income_tax: tax,
    martyrs_fund: martyrs,
    emergency_fund: emergency,
    bonuses,
    medical_insurance: medical,
    other_deductions: otherDed,
    net_salary: net,
  };
}

/** Monthly medical insurance of a plan: off → 0, percent → % of the basic salary, else the fixed amount. */
export function planMedicalInsurance(
  plan: { medical_insurance_enabled?: boolean | null; medical_insurance_amount?: number | string | null; medical_insurance_is_percent?: boolean | null } | null | undefined,
  baseSalary: number,
): number {
  if (!plan?.medical_insurance_enabled) return 0;
  const amount = Math.max(0, Number(plan.medical_insurance_amount) || 0);
  return r2(plan.medical_insurance_is_percent ? (baseSalary * amount) / 100 : amount);
}

/** Equal installments; the last one absorbs rounding. */
export function buildInstallments(total: number, count: number, firstMonth: string) {
  const each = Math.floor((total / count) * 100) / 100;
  const [y, m] = firstMonth.split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, k) => ({
    installment_no: k + 1,
    due_month: new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 10),
    amount: k === count - 1 ? r2(total - each * (count - 1)) : each,
  }));
}

/** Overtime minutes worked on weekly rest days (0=Sun … 5=Fri) or approved official holidays. Pure. */
export function restDayOvertimeMinutes(
  rows: { date: string; overtime_minutes: number }[],
  holidays: readonly string[],
  weekendDays: readonly number[] = [5],
): number {
  const hol = new Set(holidays);
  const wk = new Set(weekendDays);
  return rows.reduce((s, r) => (hol.has(r.date) || wk.has(new Date(`${r.date}T00:00:00Z`).getUTCDay()) ? s + (r.overtime_minutes || 0) : s), 0);
}
