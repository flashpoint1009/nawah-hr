/**
 * Egyptian statutory calculations for 2026 (Income Tax Law & Social Insurance Law 148/2019).
 * Pure module — no React/DOM/DB.
 */

export const EGYPT_2026_STATUTORY = {
  annualPersonalExemption: 20000,
  insuranceMinWage: 2700,
  insuranceMaxWage: 16700,
  insuranceEmployeeRate: 0.11,
  insuranceEmployerRate: 0.1875,
  martyrsFundRate: 0.0005,
  emergencyFundRate: 0.01,
};

export const EGYPT_TAX_BRACKETS = [
  { max: 40000, rate: 0.0 },
  { max: 55000, rate: 0.1 },
  { max: 70000, rate: 0.15 },
  { max: 200000, rate: 0.2 },
  { max: 400000, rate: 0.225 },
  { max: 1200000, rate: 0.25 },
  { max: Infinity, rate: 0.275 },
];

const r2 = (n: number) => Math.round(n * 100) / 100;

export function calculateSocialInsurance(insuranceWage: number) {
  const s = EGYPT_2026_STATUTORY;
  const bounded = Math.min(Math.max(insuranceWage, s.insuranceMinWage), s.insuranceMaxWage);
  return {
    employeeShare: r2(bounded * s.insuranceEmployeeRate),
    employerShare: r2(bounded * s.insuranceEmployerRate),
    boundedWage: bounded,
  };
}

export function calculateMonthlyIncomeTax(annualGrossTaxable: number, annualInsuranceDeduction: number) {
  const netAnnualTaxable = Math.max(
    0,
    annualGrossTaxable - annualInsuranceDeduction - EGYPT_2026_STATUTORY.annualPersonalExemption,
  );
  let tax = 0;
  let remaining = netAnnualTaxable;
  let prevLimit = 0;
  for (const b of EGYPT_TAX_BRACKETS) {
    const chunk = Math.min(remaining, b.max - prevLimit);
    if (chunk > 0) {
      tax += chunk * b.rate;
      remaining -= chunk;
    }
    prevLimit = b.max;
    if (remaining <= 0) break;
  }
  return r2(tax / 12);
}

/** Half a month per year for the first 5 years, a full month per year after. */
export function calculateEndOfServiceEgypt(yearsOfService: number, lastGrossSalary: number): number {
  if (yearsOfService <= 0) return 0;
  const first5 = Math.min(yearsOfService, 5);
  const remaining = Math.max(0, yearsOfService - 5);
  return r2((lastGrossSalary / 2) * first5 + lastGrossSalary * remaining);
}
