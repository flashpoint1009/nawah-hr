/** Per-company attendance, penalty, leave and salary rules. Pure — mirrors the database defaults and checks. */

export type CompanyPolicy = {
  cycle_start_day: number;
  /** 0 = Sunday … 5 = Friday, 6 = Saturday. */
  weekend_days: number[];
  /** Attendance-based pay: a day with no record at all is deducted (one day value). */
  unrecorded_day_unpaid: boolean;
  free_forgotten_punches: number;
  forgotten_punch_penalty_days: number;
  annual_eligibility_months: number;
  annual_monthly_accrual: number;
  annual_monthly_limit: number;
  annual_borrow_limit: number;
  casual_max_consecutive: number;
  casual_max_per_year: number;
  /** Day value = gross ÷ this. */
  salary_day_divisor: number;
  work_hours_per_day: number;
};

/** Defaults (Egyptian practice / Nilco rules) used when a company has not saved its own settings. */
export const DEFAULT_POLICY: CompanyPolicy = {
  cycle_start_day: 1,
  weekend_days: [5],
  unrecorded_day_unpaid: true,
  free_forgotten_punches: 2,
  forgotten_punch_penalty_days: 1,
  annual_eligibility_months: 6,
  annual_monthly_accrual: 1.75,
  annual_monthly_limit: 2,
  annual_borrow_limit: 2,
  casual_max_consecutive: 2,
  casual_max_per_year: 6,
  salary_day_divisor: 30,
  work_hours_per_day: 8,
};

export const WEEKDAY_LABELS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const num = (v: unknown, d: number) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? d : Number(v));

/** Fill a (possibly partial / missing) settings row with defaults. */
export function normalizePolicy(row: Partial<Record<keyof CompanyPolicy, unknown>> | null | undefined): CompanyPolicy {
  const r = row ?? {};
  const D = DEFAULT_POLICY;
  const weekend = Array.isArray(r.weekend_days) ? (r.weekend_days as unknown[]).map(Number).filter((d) => d >= 0 && d <= 6) : D.weekend_days;
  return {
    cycle_start_day: num(r.cycle_start_day, D.cycle_start_day),
    weekend_days: [...new Set(weekend)].sort(),
    unrecorded_day_unpaid: typeof r.unrecorded_day_unpaid === "boolean" ? r.unrecorded_day_unpaid : D.unrecorded_day_unpaid,
    free_forgotten_punches: num(r.free_forgotten_punches, D.free_forgotten_punches),
    forgotten_punch_penalty_days: num(r.forgotten_punch_penalty_days, D.forgotten_punch_penalty_days),
    annual_eligibility_months: num(r.annual_eligibility_months, D.annual_eligibility_months),
    annual_monthly_accrual: num(r.annual_monthly_accrual, D.annual_monthly_accrual),
    annual_monthly_limit: num(r.annual_monthly_limit, D.annual_monthly_limit),
    annual_borrow_limit: num(r.annual_borrow_limit, D.annual_borrow_limit),
    casual_max_consecutive: num(r.casual_max_consecutive, D.casual_max_consecutive),
    casual_max_per_year: num(r.casual_max_per_year, D.casual_max_per_year),
    salary_day_divisor: num(r.salary_day_divisor, D.salary_day_divisor),
    work_hours_per_day: num(r.work_hours_per_day, D.work_hours_per_day),
  };
}

const RANGES: [keyof CompanyPolicy, number, number, string][] = [
  ["cycle_start_day", 1, 28, "يوم بداية الدورة"],
  ["free_forgotten_punches", 0, 31, "مرات نسيان البصمة المسموحة"],
  ["forgotten_punch_penalty_days", 0, 3, "جزاء نسيان البصمة"],
  ["annual_eligibility_months", 0, 24, "مدة استحقاق الإجازة"],
  ["annual_monthly_accrual", 0, 5, "رصيد الإجازة الشهري"],
  ["annual_monthly_limit", 0, 31, "الحد الشهري للإجازة الاعتيادية"],
  ["annual_borrow_limit", 0, 30, "السحب على المكشوف"],
  ["casual_max_consecutive", 0, 7, "أيام العارضة المتتالية"],
  ["casual_max_per_year", 0, 30, "العارضة في السنة"],
  ["salary_day_divisor", 20, 31, "قسمة الراتب على"],
  ["work_hours_per_day", 1, 12, "ساعات اليوم"],
];

/** Arabic error messages; empty when the policy can be saved. Same limits as the database check. */
export function validatePolicy(p: CompanyPolicy): string[] {
  const errors: string[] = [];
  for (const [k, min, max, label] of RANGES) {
    const v = p[k] as number;
    if (!Number.isFinite(v) || v < min || v > max) errors.push(`${label}: يجب أن تكون بين ${min} و ${max}`);
  }
  for (const k of ["cycle_start_day", "free_forgotten_punches", "annual_eligibility_months", "casual_max_consecutive", "casual_max_per_year", "salary_day_divisor"] as const) {
    if (!Number.isInteger(p[k])) errors.push(`${RANGES.find((r) => r[0] === k)![3]}: رقم صحيح فقط`);
  }
  if (p.weekend_days.length > 3) errors.push("أيام الراحة الأسبوعية: 3 أيام كحد أقصى");
  if (p.casual_max_consecutive > p.casual_max_per_year) errors.push("أيام العارضة المتتالية لا تزيد عن رصيد السنة");
  return errors;
}

/** Penalty days for the n-th forgotten punch of the month (1-based). */
export function forgottenPunchPenalty(sequence: number, p: Pick<CompanyPolicy, "free_forgotten_punches" | "forgotten_punch_penalty_days">): number {
  return sequence <= p.free_forgotten_punches ? 0 : p.forgotten_punch_penalty_days;
}
