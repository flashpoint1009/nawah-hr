/** Per-company attendance, penalty, leave and salary rules. Pure — mirrors the database defaults and checks. */

/** none = from the first minute; daily = shift grace each day; monthly = a monthly pool; daily_monthly = both. */
export type LateGraceMode = "none" | "daily" | "monthly" | "daily_monthly";
/** with_late = early leave joins lateness (same pool/deduction); separate = deducted alone from the first minute; ignore = not deducted. */
export type EarlyLeaveMode = "with_late" | "separate" | "ignore";
/** minutes = minute value × plan multiplier; tiers = each late day costs a fraction of a day. */
export type LateDeductionMethod = "minutes" | "tiers";
/** A late day up to `up_to` minutes costs `days` (null = anything above the previous tier). */
export type LateTier = { up_to: number | null; days: number };

export type CompanyPolicy = {
  cycle_start_day: number;
  /** 0 = Sunday … 5 = Friday, 6 = Saturday. */
  weekend_days: number[];
  /** Attendance-based pay: a day with no record at all is deducted (one day value). */
  unrecorded_day_unpaid: boolean;
  /** First day attendance and absence are judged (company «بداية الاحتساب»). Days before it are neither paid nor deducted; null = from each employee's hire date. */
  attendance_start_date: string | null;
  late_grace_mode: LateGraceMode;
  late_monthly_grace_minutes: number;
  early_leave_mode: EarlyLeaveMode;
  late_deduction_method: LateDeductionMethod;
  late_tiers: LateTier[];
  /** Shift used for employees with no shift of their own (null = no lateness for them). */
  default_shift_id: string | null;
  free_forgotten_punches: number;
  forgotten_punch_penalty_days: number;
  annual_eligibility_months: number;
  annual_monthly_accrual: number;
  annual_monthly_limit: number;
  annual_borrow_limit: number;
  annual_min_days_per_request: number;
  /** 0 = no limit. */
  annual_max_days_per_request: number;
  annual_notice_days: number;
  casual_max_consecutive: number;
  casual_max_per_year: number;
  casual_auto_approve: boolean;
  /** Day value = gross ÷ this. */
  salary_day_divisor: number;
  work_hours_per_day: number;
};

export const DEFAULT_LATE_TIERS: LateTier[] = [
  { up_to: 30, days: 0.25 },
  { up_to: 60, days: 0.5 },
  { up_to: null, days: 1 },
];

/** Defaults (Egyptian practice / Nilco rules) used when a company has not saved its own settings. */
export const DEFAULT_POLICY: CompanyPolicy = {
  cycle_start_day: 1,
  weekend_days: [5],
  unrecorded_day_unpaid: true,
  attendance_start_date: null,
  late_grace_mode: "daily_monthly",
  late_monthly_grace_minutes: 60,
  early_leave_mode: "with_late",
  late_deduction_method: "minutes",
  late_tiers: DEFAULT_LATE_TIERS,
  default_shift_id: null,
  free_forgotten_punches: 2,
  forgotten_punch_penalty_days: 1,
  annual_eligibility_months: 6,
  annual_monthly_accrual: 1.75,
  annual_monthly_limit: 2,
  annual_borrow_limit: 2,
  annual_min_days_per_request: 1,
  annual_max_days_per_request: 0,
  annual_notice_days: 0,
  casual_max_consecutive: 2,
  casual_max_per_year: 6,
  casual_auto_approve: true,
  salary_day_divisor: 30,
  work_hours_per_day: 8,
};

export const WEEKDAY_LABELS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export const LATE_GRACE_MODE_LABELS: Record<LateGraceMode, { title: string; hint: string }> = {
  none: { title: "من أول دقيقة", hint: "أي دقيقة تأخير تتخصم، من غير سماح يومي ولا شهري" },
  daily: { title: "سماح يومي", hint: "سماح الوردية كل يوم، والتأخير يتحسب من بعد نهاية السماح" },
  monthly: { title: "رصيد شهري", hint: "كل دقيقة تتجمع، وبعد خلوص الرصيد كل دقيقة تتخصم" },
  daily_monthly: { title: "يومي + شهري", hint: "سماح الوردية كل يوم (التأخير من بعد نهايته)، وبعده رصيد شهري قبل الخصم" },
};
export const EARLY_LEAVE_MODE_LABELS: Record<EarlyLeaveMode, string> = {
  with_late: "يتجمع مع التأخير (نفس الرصيد ونفس الخصم)",
  separate: "خصم منفصل من أول دقيقة",
  ignore: "لا يُخصم",
};

const num = (v: unknown, d: number) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? d : Number(v));
const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

function normalizeTiers(v: unknown): LateTier[] {
  if (!Array.isArray(v) || !v.length) return DEFAULT_LATE_TIERS;
  return v.map((t) => {
    const r = (t ?? {}) as { up_to?: unknown; days?: unknown };
    return { up_to: r.up_to === null || r.up_to === undefined || r.up_to === "" ? null : Number(r.up_to), days: num(r.days, 0) };
  });
}

/** Fill a (possibly partial / missing) settings row with defaults. */
const isoDate = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function normalizePolicy(row: Partial<Record<keyof CompanyPolicy, unknown>> | null | undefined): CompanyPolicy {
  const r = row ?? {};
  const D = DEFAULT_POLICY;
  const weekend = Array.isArray(r.weekend_days) ? (r.weekend_days as unknown[]).map(Number).filter((d) => d >= 0 && d <= 6) : D.weekend_days;
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    cycle_start_day: num(r.cycle_start_day, D.cycle_start_day),
    weekend_days: [...new Set(weekend)].sort(),
    unrecorded_day_unpaid: bool(r.unrecorded_day_unpaid, D.unrecorded_day_unpaid),
    attendance_start_date: isoDate(r.attendance_start_date),
    late_grace_mode: pick(r.late_grace_mode, ["none", "daily", "monthly", "daily_monthly"] as const, D.late_grace_mode),
    late_monthly_grace_minutes: num(r.late_monthly_grace_minutes, D.late_monthly_grace_minutes),
    early_leave_mode: pick(r.early_leave_mode, ["with_late", "separate", "ignore"] as const, D.early_leave_mode),
    late_deduction_method: pick(r.late_deduction_method, ["minutes", "tiers"] as const, D.late_deduction_method),
    late_tiers: normalizeTiers(r.late_tiers),
    default_shift_id: typeof r.default_shift_id === "string" && r.default_shift_id ? r.default_shift_id : null,
    free_forgotten_punches: num(r.free_forgotten_punches, D.free_forgotten_punches),
    forgotten_punch_penalty_days: num(r.forgotten_punch_penalty_days, D.forgotten_punch_penalty_days),
    annual_eligibility_months: num(r.annual_eligibility_months, D.annual_eligibility_months),
    annual_monthly_accrual: num(r.annual_monthly_accrual, D.annual_monthly_accrual),
    annual_monthly_limit: num(r.annual_monthly_limit, D.annual_monthly_limit),
    annual_borrow_limit: num(r.annual_borrow_limit, D.annual_borrow_limit),
    annual_min_days_per_request: num(r.annual_min_days_per_request, D.annual_min_days_per_request),
    annual_max_days_per_request: num(r.annual_max_days_per_request, D.annual_max_days_per_request),
    annual_notice_days: num(r.annual_notice_days, D.annual_notice_days),
    casual_max_consecutive: num(r.casual_max_consecutive, D.casual_max_consecutive),
    casual_max_per_year: num(r.casual_max_per_year, D.casual_max_per_year),
    casual_auto_approve: bool(r.casual_auto_approve, D.casual_auto_approve),
    salary_day_divisor: num(r.salary_day_divisor, D.salary_day_divisor),
    work_hours_per_day: num(r.work_hours_per_day, D.work_hours_per_day),
  };
}

type NumericKey = { [K in keyof CompanyPolicy]: CompanyPolicy[K] extends number ? K : never }[keyof CompanyPolicy];

const RANGES: [NumericKey, number, number, string][] = [
  ["cycle_start_day", 1, 28, "يوم بداية الدورة"],
  ["late_monthly_grace_minutes", 0, 600, "رصيد السماح الشهري"],
  ["free_forgotten_punches", 0, 31, "مرات نسيان البصمة المسموحة"],
  ["forgotten_punch_penalty_days", 0, 3, "جزاء نسيان البصمة"],
  ["annual_eligibility_months", 0, 24, "مدة استحقاق الإجازة"],
  ["annual_monthly_accrual", 0, 5, "رصيد الإجازة الشهري"],
  ["annual_monthly_limit", 0, 31, "الحد الشهري للإجازة الاعتيادية"],
  ["annual_borrow_limit", 0, 30, "السحب على المكشوف"],
  ["annual_min_days_per_request", 1, 30, "أقل مدة للطلب"],
  ["annual_max_days_per_request", 0, 60, "أقصى مدة للطلب"],
  ["annual_notice_days", 0, 60, "مدة الإخطار المسبق"],
  ["casual_max_consecutive", 0, 7, "أيام العارضة المتتالية"],
  ["casual_max_per_year", 0, 30, "العارضة في السنة"],
  ["salary_day_divisor", 20, 31, "قسمة الراتب على"],
  ["work_hours_per_day", 1, 12, "ساعات اليوم"],
];
const INTEGER_KEYS: NumericKey[] = ["cycle_start_day", "late_monthly_grace_minutes", "free_forgotten_punches", "annual_eligibility_months", "annual_min_days_per_request", "annual_max_days_per_request", "annual_notice_days", "casual_max_consecutive", "casual_max_per_year", "salary_day_divisor"];

/** Arabic error messages; empty when the policy can be saved. Same limits as the database check. */
export function validatePolicy(p: CompanyPolicy): string[] {
  const errors: string[] = [];
  for (const [k, min, max, label] of RANGES) {
    const v = p[k];
    if (!Number.isFinite(v) || v < min || v > max) errors.push(`${label}: يجب أن تكون بين ${min} و ${max}`);
  }
  for (const k of INTEGER_KEYS) {
    if (Number.isFinite(p[k]) && !Number.isInteger(p[k])) errors.push(`${RANGES.find((r) => r[0] === k)![3]}: رقم صحيح فقط`);
  }
  if (p.weekend_days.length > 3) errors.push("أيام الراحة الأسبوعية: 3 أيام كحد أقصى");
  if (p.casual_max_consecutive > p.casual_max_per_year) errors.push("أيام العارضة المتتالية لا تزيد عن رصيد السنة");
  if (p.annual_max_days_per_request > 0 && p.annual_max_days_per_request < p.annual_min_days_per_request) errors.push("أقصى مدة للطلب لا تقل عن أقل مدة");
  errors.push(...validateTiers(p.late_tiers));
  return errors;
}

/** Tiers: 1–6 rows, ascending limits, only the last may be open-ended, 0–3 days each. */
export function validateTiers(tiers: LateTier[]): string[] {
  const errors: string[] = [];
  if (!tiers.length || tiers.length > 6) errors.push("شرائح التأخير: من شريحة إلى 6 شرائح");
  let prev = 0;
  tiers.forEach((t, i) => {
    const last = i === tiers.length - 1;
    if (t.up_to === null && !last) errors.push("شرائح التأخير: «أكثر من ذلك» تكون آخر شريحة فقط");
    if (t.up_to !== null && (!Number.isInteger(t.up_to) || t.up_to <= prev || t.up_to > 600)) errors.push(`شرائح التأخير: حد الشريحة ${i + 1} لازم يكون أكبر من اللي قبلها (حتى 600 دقيقة)`);
    if (!Number.isFinite(t.days) || t.days < 0 || t.days > 3) errors.push(`شرائح التأخير: خصم الشريحة ${i + 1} بين 0 و 3 أيام`);
    if (t.up_to !== null) prev = t.up_to;
  });
  return errors;
}

/** Penalty days for the n-th forgotten punch of the month (1-based). */
export function forgottenPunchPenalty(sequence: number, p: Pick<CompanyPolicy, "free_forgotten_punches" | "forgotten_punch_penalty_days">): number {
  return sequence <= p.free_forgotten_punches ? 0 : p.forgotten_punch_penalty_days;
}
