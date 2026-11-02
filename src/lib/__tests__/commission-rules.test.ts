import { describe, it, expect } from "vitest";
import { computeCommission, commissionPlanSchema, DEFAULT_PLANS, repPerformance } from "../commission-rules";
const p = (sales: number, collected = 0, visits = 0) => ({ sales, collected, visits, new_customers: 0 });
describe("commission models", () => {
  it("tiers: below first tier pays nothing", () => expect(computeCommission(DEFAULT_PLANS.tiers, p(70000)).amount).toBe(0));
  it("tiers: 110% achievement uses the 100% tier rate on total", () => expect(computeCommission(DEFAULT_PLANS.tiers, p(110000)).amount).toBe(2750));
  it("tiers: company-edited excess basis pays only above target", () => {
    const plan = { model: "tiers" as const, config: { target: 100000, basis: "excess" as const, tiers: [{ from_pct: 100, rate: 10 }] } };
    expect(computeCommission(plan, p(130000)).amount).toBe(3000);
  });
  it("kpi: weights must total 100", () => expect(commissionPlanSchema.safeParse({ model: "kpi", config: { ...DEFAULT_PLANS.kpi.config, kpis: [{ key: "sales", weight: 50, target: 1 }] } }).success).toBe(false));
  it("kpi: full score pays the full pool", () => expect(computeCommission(DEFAULT_PLANS.kpi, p(100000, 90000, 80)).amount).toBe(3000));
  it("kpi: score under minimum pays nothing", () => expect(computeCommission(DEFAULT_PLANS.kpi, p(20000, 0, 0)).amount).toBe(0));
  it("collection: rate on collected money", () => expect(computeCommission(DEFAULT_PLANS.collection, p(100000, 50000)).amount).toBe(1000));
  it("collection gate: blocked under the collection percentage", () => {
    const plan = { model: "collection" as const, config: { mode: "gate" as const, rate: 2, gate_pct: 85 } };
    expect(computeCommission(plan, p(100000, 80000)).amount).toBe(0);
    expect(computeCommission(plan, p(100000, 90000)).amount).toBe(2000);
  });
  it("split: shares must total 100 and divide the pool", () => {
    expect(commissionPlanSchema.safeParse({ model: "split", config: { rate: 3, rep_share: 60, supervisor_share: 30, manager_share: 15 } }).success).toBe(false);
    expect(computeCommission(DEFAULT_PLANS.split, p(100000)).shares).toEqual({ rep: 1800, supervisor: 750, manager: 450 });
  });
  it("performance counts only delivered orders in range", () => {
    const perf = repPerformance("r", "2026-11-01", "2026-11-30", { orders: [{ rep_id: "r", order_date: "2026-11-05", status: "delivered", total: 500 }, { rep_id: "r", order_date: "2026-11-06", status: "approved", total: 900 }, { rep_id: "r", order_date: "2026-10-30", status: "delivered", total: 100 }], collections: [], visits: [], customers: [] });
    expect(perf.sales).toBe(500);
  });
});
