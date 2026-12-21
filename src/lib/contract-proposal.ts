import { ANNUAL_BILLABLE_MONTHS, estimatePlanCost, type PlanEstimateInput } from "./pricing-rules";

export const DEFAULT_CONTRACT_DISCOUNT = 20;
export type BillingCycle = "monthly" | "quarterly" | "yearly";
export const CYCLE_MONTHS: Record<BillingCycle, number> = { monthly: 1, quarterly: 3, yearly: ANNUAL_BILLABLE_MONTHS };

const money = (n: number) => Math.round(n * 100) / 100;

/** Contract totals from the public tiered company prices; annual charges 10 months instead of 12. */
export function computeContract(input: PlanEstimateInput & { discountPct: number; cycle: BillingCycle; setupFee: number }) {
  const est = estimatePlanCost(input);
  const pct = Math.min(100, Math.max(0, Number.isFinite(input.discountPct) ? input.discountPct : 0));
  const months = CYCLE_MONTHS[input.cycle];
  const monthlyGross = est.monthly;
  const monthlyNet = money(monthlyGross * (1 - pct / 100));
  const periodGross = monthlyGross * months;
  const periodDiscount = money(periodGross * pct / 100);
  const setupFee = Math.max(0, Number.isFinite(input.setupFee) ? input.setupFee : 0);
  return {
    ...est, pct, months, monthlyGross, monthlyNet,
    periodGross, periodDiscount, periodNet: money(periodGross - periodDiscount),
    yearlyNet: money(monthlyNet * ANNUAL_BILLABLE_MONTHS), setupFee,
    firstPayment: money(periodGross - periodDiscount + setupFee),
  };
}
