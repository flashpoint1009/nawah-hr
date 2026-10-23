/** Employee pay plans: one plan holds every pay/attendance/leave rule for its employees. */
export type PayPlan = {
  id: string;
  plan_no: number;
  name: string;
  is_active: boolean;
  pay_basis: "attendance" | "monthly" | "hourly";
  overtime_early: boolean;
  overtime_after: boolean;
  overtime_rate: number;
  overtime_tiered?: boolean;
  overtime_tier1_rate?: number;
  overtime_tier2_rate?: number;
  overtime_tier3_rate?: number;
  monthly_late_grace_minutes: number;
  late_permissions_per_month: number | null;
  late_deduction_enabled: boolean;
  late_deduction_multiplier: number;
  early_leave_deduction_enabled: boolean;
  heavy_late_enabled: boolean;
  heavy_late_threshold_minutes: number;
  heavy_late_unapproved_penalty: number;
  absence_deduction_multiplier: number;
  unpaid_leave_deduction_enabled: boolean;
  unpaid_leave_deduction_multiplier: number;
  annual_probation_months: number;
  annual_monthly_accrual: number;
  annual_monthly_cap: number;
  attendance_exempt?: boolean;
  social_insurance_enabled?: boolean;
  medical_insurance_enabled?: boolean;
  income_tax_enabled?: boolean;
  notes?: string | null;
};
export type PayPlanItem = { kind: "earning" | "deduction"; label: string; amount: number; is_percent: boolean };

type Settings = Record<string, unknown>;
type EmployeeRules = { pay_basis?: string | null; overtime_early?: boolean | null; overtime_after?: boolean | null; overtime_rate?: number | string | null };

/** A plan wins over company settings and personal fields; without a plan nothing changes. */
export function resolvePayRules(settings: Settings, emp: EmployeeRules, plan: Partial<PayPlan> | null | undefined) {
  const s = settings as any;
  const num = (v: unknown, d: number) => (v == null || v === "" || Number.isNaN(Number(v)) ? d : Number(v));
  if (!plan) {
    return {
      payBasis: String(emp.pay_basis ?? "attendance"),
      overtime: { early: emp.overtime_early === true, after: emp.overtime_after === true, rate: num(emp.overtime_rate, 1), tiers: null as null | [number, number, number] },
      lateEnabled: s.late_deduction_enabled !== false,
      earlyEnabled: s.early_leave_deduction_enabled !== false,
      lateMult: num(s.late_deduction_multiplier, 1),
      absenceMult: num(s.absence_deduction_multiplier, 1),
      monthlyGrace: Math.max(0, num(s.monthly_late_grace_minutes, 0)),
      latePermissionsPerMonth: null as number | null,
      unpaidLeaveEnabled: s.unpaid_leave_deduction_enabled !== false,
      unpaidLeaveMult: num(s.unpaid_leave_deduction_multiplier, 1),
      heavyEnabled: s.heavy_late_enabled !== false,
      heavyThreshold: Math.max(1, num(s.heavy_late_threshold_minutes, 120)),
      heavyPenalty: Math.max(0, num(s.heavy_late_unapproved_penalty, 0)),
      planNo: null as number | null,
    };
  }
  return {
    payBasis: String(plan.pay_basis ?? "attendance"),
    overtime: { early: plan.overtime_early === true, after: plan.overtime_after === true, rate: num(plan.overtime_rate, 1), tiers: plan.overtime_tiered === true ? [num(plan.overtime_tier1_rate, 1.35), num(plan.overtime_tier2_rate, 1.5), num(plan.overtime_tier3_rate, 2)] as [number, number, number] : null },
    lateEnabled: plan.late_deduction_enabled !== false,
    earlyEnabled: plan.early_leave_deduction_enabled !== false,
    lateMult: num(plan.late_deduction_multiplier, 1),
    absenceMult: num(plan.absence_deduction_multiplier, 1),
    monthlyGrace: Math.max(0, num(plan.monthly_late_grace_minutes, 0)),
    latePermissionsPerMonth: plan.late_permissions_per_month == null ? null : Math.max(0, Number(plan.late_permissions_per_month)),
    unpaidLeaveEnabled: plan.unpaid_leave_deduction_enabled !== false,
    unpaidLeaveMult: num(plan.unpaid_leave_deduction_multiplier, 1),
    heavyEnabled: plan.heavy_late_enabled !== false,
    heavyThreshold: Math.max(1, num(plan.heavy_late_threshold_minutes, 120)),
    heavyPenalty: Math.max(0, num(plan.heavy_late_unapproved_penalty, 0)),
    planNo: plan.plan_no ?? null,
  };
}

/** Only the first N approved late permissions (by date) count as approved; the rest are unapproved. */
export function cappedLatePermissions(dates: string[], cap: number | null) {
  const sorted = [...new Set(dates)].sort();
  return new Set(cap == null ? sorted : sorted.slice(0, cap));
}

/** Plan items: fixed amount or % of the monthly basic salary. */
export function planItemTotals(items: PayPlanItem[], base: number) {
  let earnings = 0, deductions = 0;
  const lines = items.map((i) => {
    const amount = Math.round((i.is_percent ? (base * Number(i.amount)) / 100 : Number(i.amount)) * 100) / 100;
    if (i.kind === "earning") earnings += amount; else deductions += amount;
    return { kind: i.kind, label: i.label, amount };
  });
  return { earnings: Math.round(earnings * 100) / 100, deductions: Math.round(deductions * 100) / 100, lines };
}

/** Parse rows of a "code / plan number" sheet. */
export function parsePlanSheet(rows: unknown[][]) {
  const norm = (v: unknown) => String(v ?? "").replace(/\s/g, "").toLowerCase();
  const headerIdx = rows.findIndex((r) => r.some((c) => /كود|code/.test(norm(c))) && r.some((c) => /plan|خطة|خطه|بلان/.test(norm(c))));
  if (headerIdx < 0) throw new Error("لازم الشيت يكون فيه عمود «كود الموظف» وعمود «رقم الخطة / Plan»");
  const h = rows[headerIdx]!;
  const codeCol = h.findIndex((c) => /كود|code/.test(norm(c)));
  const planCol = h.findIndex((c) => /plan|خطة|خطه|بلان/.test(norm(c)));
  const out: { code: string; plan_no: number; row: number }[] = [];
  const errors: string[] = [];
  rows.slice(headerIdx + 1).forEach((r, i) => {
    const code = String(r[codeCol] ?? "").trim().replace(/\.0+$/, "");
    const raw = String(r[planCol] ?? "").trim().replace(/^plan\s*/i, "");
    if (!code && !raw) return;
    const plan = Number(raw);
    if (!code || !Number.isInteger(plan) || plan < 1) errors.push(`صف ${headerIdx + i + 2}: كود أو رقم خطة غير صحيح`);
    else out.push({ code, plan_no: plan, row: headerIdx + i + 2 });
  });
  const seen = new Map<string, number>();
  for (const r of out) {
    const k = r.code.replace(/^EMP-/i, "").replace(/^0+/, "");
    if (seen.has(k) && seen.get(k) !== r.plan_no) errors.push(`كود ${r.code} متكرر بخطتين مختلفتين`);
    seen.set(k, r.plan_no);
  }
  return { rows: out, errors };
}

/** Daily overtime tiers: first 2 hours × tier1, next 2 hours × tier2, the rest × tier3. */
export function tieredOvertimePay(dailyMinutes: number[], minuteRate: number, tiers: [number, number, number]) {
  let total = 0;
  for (const raw of dailyMinutes) {
    const m = Math.max(0, raw);
    const a = Math.min(m, 120), b = Math.min(Math.max(m - 120, 0), 120), c = Math.max(m - 240, 0);
    total += (a * tiers[0] + b * tiers[1] + c * tiers[2]) * minuteRate;
  }
  return Math.round(total * 100) / 100;
}

/** A department and every department under it (any depth); safe against cycles. */
export function departmentWithChildren(rootId: string, depts: { id: string; parent_id: string | null }[]): Set<string> {
  const out = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of depts) if (d.parent_id && out.has(d.parent_id) && !out.has(d.id)) { out.add(d.id); grew = true; }
  }
  return out;
}
