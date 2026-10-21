/**
 * قواعد احتساب الرواتب القانونية (مصر افتراضياً).
 * دوال خالصة بدون أي اعتماد على الخادم أو المتصفح.
 */

export type TaxBand = { upTo: number | null; rate: number };
export type TaxLadder = { maxAnnualNet: number | null; bands: TaxBand[] };

export type CountryRules = {
  countryCode: string;
  currencyCode: string;
  annualPersonalExemption: number;
  taxLadders: TaxLadder[];
  insuranceEmployeeRate: number;
  insuranceEmployerRate: number;
  insuranceMinWage: number;
  insuranceMaxWage: number;
  emergencyFundRate: number;
  martyrsFundRate: number;
};

/** قيم مصر 2026 — تُستخدم عند غياب صف القواعد في قاعدة البيانات */
export const EGYPT_2026: CountryRules = {
  countryCode: "EG",
  currencyCode: "EGP",
  annualPersonalExemption: 20000,
  insuranceEmployeeRate: 11,
  insuranceEmployerRate: 18.75,
  insuranceMinWage: 2700,
  insuranceMaxWage: 16700,
  emergencyFundRate: 1,
  martyrsFundRate: 0.05,
  taxLadders: [
    {
      maxAnnualNet: 600000,
      bands: [
        { upTo: 40000, rate: 0 },
        { upTo: 55000, rate: 10 },
        { upTo: 70000, rate: 15 },
        { upTo: 200000, rate: 20 },
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    {
      maxAnnualNet: 700000,
      bands: [
        { upTo: 55000, rate: 10 },
        { upTo: 70000, rate: 15 },
        { upTo: 200000, rate: 20 },
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    {
      maxAnnualNet: 800000,
      bands: [
        { upTo: 70000, rate: 15 },
        { upTo: 200000, rate: 20 },
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    {
      maxAnnualNet: 900000,
      bands: [
        { upTo: 200000, rate: 20 },
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    {
      maxAnnualNet: 1200000,
      bands: [
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    {
      maxAnnualNet: null,
      bands: [
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
  ],
};

export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/** يختار السلّم الضريبي حسب صافي الدخل السنوي (نظام سحب الإعفاءات) */
export function pickLadder(annualNet: number, ladders: TaxLadder[]): TaxLadder {
  const sorted = [...ladders].sort(
    (a, b) => (a.maxAnnualNet ?? Infinity) - (b.maxAnnualNet ?? Infinity),
  );
  for (const l of sorted) {
    if (l.maxAnnualNet === null || annualNet <= l.maxAnnualNet) return l;
  }
  return sorted[sorted.length - 1] ?? { maxAnnualNet: null, bands: [] };
}

/** ضريبة سنوية على صافي الدخل الخاضع (بعد التأمينات والإعفاء الشخصي) */
export function annualIncomeTax(annualNet: number, rules: CountryRules): number {
  if (annualNet <= 0) return 0;
  const ladder = pickLadder(annualNet, rules.taxLadders);
  // التقريب لأقرب عشرة جنيهات كما ينص القانون
  const base = Math.floor(annualNet / 10) * 10;
  let remaining = base;
  let prev = 0;
  let tax = 0;
  for (const band of ladder.bands) {
    const top = band.upTo ?? Infinity;
    const slice = Math.max(0, Math.min(base, top) - prev);
    if (slice <= 0 && remaining <= 0) break;
    tax += (slice * band.rate) / 100;
    remaining -= slice;
    prev = top;
    if (remaining <= 0) break;
  }
  return round2(tax);
}

export type MonthlyTaxInput = {
  /** الدخل الشهري الخاضع للضريبة (شامل البدلات الخاضعة والحوافز) */
  monthlyTaxableIncome: number;
  /** حصة الموظف الشهرية من التأمينات (تُخصم قبل الضريبة) */
  monthlyEmployeeInsurance: number;
  rules: CountryRules;
};

/** ضريبة المرتبات الشهرية = الضريبة السنوية ÷ 12 */
export function monthlyIncomeTax({
  monthlyTaxableIncome,
  monthlyEmployeeInsurance,
  rules,
}: MonthlyTaxInput): { monthly: number; annual: number; annualNet: number } {
  const annualGross = Math.max(0, monthlyTaxableIncome) * 12;
  const annualNet = Math.max(
    0,
    annualGross - monthlyEmployeeInsurance * 12 - rules.annualPersonalExemption,
  );
  const annual = annualIncomeTax(annualNet, rules);
  return { monthly: round2(annual / 12), annual, annualNet };
}

/** أجر الاشتراك التأميني بعد تطبيق الحد الأدنى والأقصى */
export function insuranceWageOf(fixedWage: number, rules: CountryRules): number {
  if (fixedWage <= 0) return 0;
  return round2(Math.min(Math.max(fixedWage, rules.insuranceMinWage), rules.insuranceMaxWage));
}

export type InsuranceResult = {
  insuranceWage: number;
  employee: number;
  employer: number;
  emergencyFund: number;
};

export function socialInsurance(fixedWage: number, rules: CountryRules): InsuranceResult {
  const insuranceWage = insuranceWageOf(fixedWage, rules);
  return {
    insuranceWage,
    employee: round2((insuranceWage * rules.insuranceEmployeeRate) / 100),
    employer: round2((insuranceWage * rules.insuranceEmployerRate) / 100),
    emergencyFund: round2((insuranceWage * rules.emergencyFundRate) / 100),
  };
}

/** مكافأة نهاية الخدمة وفق قانون العمل المصري: نصف شهر عن كل سنة من أول 5 سنوات، وشهر كامل بعدها */
export function endOfServiceEgypt(monthlyWage: number, years: number): number {
  if (monthlyWage <= 0 || years <= 0) return 0;
  const firstFive = Math.min(years, 5);
  const rest = Math.max(0, years - 5);
  return round2(monthlyWage * 0.5 * firstFive + monthlyWage * rest);
}

/** سنوات الخدمة (بكسورها) حتى تاريخ معيّن */
export function serviceYears(hireDate: string | null, until: Date = new Date()): number {
  if (!hireDate) return 0;
  const start = new Date(`${hireDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start)) return 0;
  const diff = until.getTime() - start;
  if (diff <= 0) return 0;
  return diff / (365.25 * 24 * 60 * 60 * 1000);
}

/**
 * رصيد الإجازة السنوية وفق قانون العمل المصري:
 * لا استحقاق قبل ٦ أشهر، ٢١ يوماً بعدها، و٣٠ يوماً لمن أمضى ١٠ سنوات أو تجاوز سن الخمسين.
 */
export function annualLeaveEntitlementEgypt(years: number, age?: number | null): number {
  if (years < 0.5) return 0;
  if (years >= 10 || (age ?? 0) >= 50) return 30;
  return 21;
}

/** Splits an allowance into taxable and exempt parts. A taxable allowance may carry a monthly exempt amount. */
export function splitTaxable(amount: number, isTaxable: boolean, exemptAmount = 0) {
  if (!isTaxable) return { taxable: 0, exempt: amount };
  const exempt = Math.min(amount, Math.max(0, exemptAmount));
  return { taxable: amount - exempt, exempt };
}
