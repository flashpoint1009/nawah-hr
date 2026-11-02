import { z } from "zod";
/** Sales commission models. Every number is company-editable; defaults below are only starting suggestions. */
const pct = z.coerce.number().min(0).max(1000);
const rate = z.coerce.number().min(0).max(100);
export const tiersConfig = z.object({ target: z.coerce.number().min(0).max(1e10), basis: z.enum(["total", "excess"]), tiers: z.array(z.object({ from_pct: pct, rate })).min(1).max(10) });
export const kpiConfig = z.object({ pool_rate: rate, min_score: z.coerce.number().min(0).max(100), kpis: z.array(z.object({ key: z.enum(["sales", "collection", "visits", "new_customers"]), weight: z.coerce.number().min(0).max(100), target: z.coerce.number().min(0).max(1e10) })).min(1).max(4) }).refine(v => Math.round(v.kpis.reduce((s, k) => s + k.weight, 0)) === 100, "مجموع الأوزان يجب أن يكون 100%");
export const collectionConfig = z.object({ mode: z.enum(["on_collected", "gate"]), rate, gate_pct: z.coerce.number().min(0).max(100) });
export const splitConfig = z.object({ rate, rep_share: z.coerce.number().min(0).max(100), supervisor_share: z.coerce.number().min(0).max(100), manager_share: z.coerce.number().min(0).max(100) }).refine(v => Math.round(v.rep_share + v.supervisor_share + v.manager_share) === 100, "مجموع الحصص يجب أن يكون 100%");
export const commissionPlanSchema = z.discriminatedUnion("model", [
  z.object({ model: z.literal("tiers"), config: tiersConfig }),
  z.object({ model: z.literal("kpi"), config: kpiConfig }),
  z.object({ model: z.literal("collection"), config: collectionConfig }),
  z.object({ model: z.literal("split"), config: splitConfig }),
]);
export type CommissionPlan = z.infer<typeof commissionPlanSchema>;
export type CommissionModel = CommissionPlan["model"];
export const MODEL_LABEL: Record<CommissionModel, string> = { tiers: "شرائح تحقيق التارجت", kpi: "محددات أداء بأوزان", collection: "مشروطة بالتحصيل", split: "توزيع على المستويات" };
export const KPI_LABEL: Record<string, string> = { sales: "قيمة المبيعات", collection: "نسبة التحصيل %", visits: "الزيارات المكتملة", new_customers: "عملاء جدد" };
export const DEFAULT_PLANS: { [K in CommissionModel]: Extract<CommissionPlan, { model: K }> } = {
  tiers: { model: "tiers", config: { target: 100000, basis: "total", tiers: [{ from_pct: 80, rate: 1.5 }, { from_pct: 100, rate: 2.5 }, { from_pct: 120, rate: 3.5 }] } },
  kpi: { model: "kpi", config: { pool_rate: 3, min_score: 60, kpis: [{ key: "sales", weight: 50, target: 100000 }, { key: "collection", weight: 30, target: 90 }, { key: "visits", weight: 20, target: 80 }] } },
  collection: { model: "collection", config: { mode: "on_collected", rate: 2, gate_pct: 85 } },
  split: { model: "split", config: { rate: 3, rep_share: 60, supervisor_share: 25, manager_share: 15 } },
};
export type Performance = { sales: number; collected: number; visits: number; new_customers: number };
export type CommissionResult = { amount: number; achievement: number; rate: number; note: string; shares?: { rep: number; supervisor: number; manager: number } };
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function computeCommission(plan: CommissionPlan, p: Performance): CommissionResult {
  const collPct = p.sales > 0 ? (p.collected / p.sales) * 100 : 0;
  if (plan.model === "tiers") {
    const c = plan.config; const ach = c.target > 0 ? (p.sales / c.target) * 100 : 0;
    const tier = [...c.tiers].sort((a, b) => b.from_pct - a.from_pct).find(t => ach >= t.from_pct);
    if (!tier) return { amount: 0, achievement: r2(ach), rate: 0, note: "لم يبلغ أول شريحة" };
    const base = c.basis === "excess" ? Math.max(0, p.sales - c.target) : p.sales;
    return { amount: r2(base * tier.rate / 100), achievement: r2(ach), rate: tier.rate, note: `شريحة من ${tier.from_pct}%` };
  }
  if (plan.model === "kpi") {
    const c = plan.config; const actual = { sales: p.sales, collection: collPct, visits: p.visits, new_customers: p.new_customers };
    const score = c.kpis.reduce((s, k) => s + (k.target > 0 ? Math.min(actual[k.key] / k.target, 1) : 1) * k.weight, 0);
    if (score < c.min_score) return { amount: 0, achievement: r2(score), rate: 0, note: `الأداء أقل من الحد الأدنى ${c.min_score}%` };
    return { amount: r2(p.sales * c.pool_rate / 100 * score / 100), achievement: r2(score), rate: c.pool_rate, note: "حسب درجة الأداء" };
  }
  if (plan.model === "collection") {
    const c = plan.config;
    if (c.mode === "on_collected") return { amount: r2(p.collected * c.rate / 100), achievement: r2(collPct), rate: c.rate, note: "على المحصّل فعليًا" };
    if (collPct < c.gate_pct) return { amount: 0, achievement: r2(collPct), rate: 0, note: `التحصيل أقل من ${c.gate_pct}%` };
    return { amount: r2(p.sales * c.rate / 100), achievement: r2(collPct), rate: c.rate, note: "تجاوز شرط التحصيل" };
  }
  const c = plan.config; const pool = p.sales * c.rate / 100;
  return { amount: r2(pool), achievement: 100, rate: c.rate, note: "إجمالي وعاء الفريق", shares: { rep: r2(pool * c.rep_share / 100), supervisor: r2(pool * c.supervisor_share / 100), manager: r2(pool * c.manager_share / 100) } };
}
/** Builds each rep's performance in a period: delivered orders count as sales, collections by date, completed visits. */
export function repPerformance(repId: string, from: string, to: string, d: { orders: { rep_id: string; order_date: string; status: string; total: number | string }[]; collections: { rep_id: string; created_at: string; amount: number | string }[]; visits: { rep_id: string; visit_date: string; status: string }[]; customers: { rep_id: string | null; created_at: string }[] }): Performance {
  const inR = (x: string) => x.slice(0, 10) >= from && x.slice(0, 10) <= to;
  return {
    sales: r2(d.orders.filter(o => o.rep_id === repId && o.status === "delivered" && inR(o.order_date)).reduce((s, o) => s + Number(o.total), 0)),
    collected: r2(d.collections.filter(c => c.rep_id === repId && inR(c.created_at)).reduce((s, c) => s + Number(c.amount), 0)),
    visits: d.visits.filter(v => v.rep_id === repId && v.status === "completed" && inR(v.visit_date)).length,
    new_customers: d.customers.filter(c => c.rep_id === repId && inR(c.created_at)).length,
  };
}
