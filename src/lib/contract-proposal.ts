import { estimateMixedCost, type PlanCounts } from "./pricing-rules";

export const DEFAULT_CONTRACT_DISCOUNT = 20;
export type BillingCycle = "monthly" | "quarterly" | "yearly";
export const CYCLE_MONTHS: Record<BillingCycle, number> = { monthly: 1, quarterly: 3, yearly: 12 };

const money = (n: number) => Math.round(n * 100) / 100;

/** Contract totals from the public package prices; discount is clamped to 0–100%. */
export function computeContract(input: PlanCounts & { discountPct: number; cycle: BillingCycle; setupFee: number }) {
  const est = estimateMixedCost(input);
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
    yearlyNet: money(monthlyNet * 12), setupFee,
    firstPayment: money(periodGross - periodDiscount + setupFee),
  };
}
