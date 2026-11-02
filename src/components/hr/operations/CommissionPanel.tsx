import { useEffect, useMemo, useState } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getCommissionPlan, saveCommissionPlan } from "@/lib/operations.functions";
import { commissionPlanSchema, computeCommission, DEFAULT_PLANS, KPI_LABEL, MODEL_LABEL, repPerformance, type CommissionModel, type CommissionPlan } from "@/lib/commission-rules";
import { splitRecipients } from "@/lib/field-sales";
import { cairoToday, type DateRange } from "@/lib/date-range";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const commissionOptions = queryOptions({ queryKey: ["commission-plan"], queryFn: () => getCommissionPlan() });
type SalesData = Parameters<typeof repPerformance>[3] & { people: { id: string | null; full_name: string | null; manager_id?: string | null }[] };
const n = (v: number) => v.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

function Num({ label, value, onChange, suffix }: { label: string; value: number; onChange: (v: number) => void; suffix?: string }) {
  return <label className="grid gap-1 text-xs text-muted-foreground">{label}<div className="flex items-center gap-1"><Input type="number" inputMode="decimal" value={value} onChange={e => onChange(Number(e.target.value))} className="h-9" />{suffix && <span>{suffix}</span>}</div></label>;
}

export function CommissionPanel({ data }: { data: SalesData }) {
  const { data: saved } = useQuery(commissionOptions);
  const qc = useQueryClient(); const save = useServerFn(saveCommissionPlan);
  const savedPlan = useMemo(() => saved ? commissionPlanSchema.safeParse({ model: saved.model, config: JSON.parse(saved.config_json) }).data ?? null : null, [saved]);
  const [plan, setPlan] = useState<CommissionPlan>(DEFAULT_PLANS.tiers);
  useEffect(() => { if (savedPlan) setPlan(savedPlan); }, [savedPlan]);
  const today = cairoToday(); const [range, setRange] = useState<DateRange>({ from: today.slice(0, 8) + "01", to: today });
  const mutation = useMutation({ mutationFn: () => save({ data: plan }), onSuccess: () => { qc.invalidateQueries({ queryKey: commissionOptions.queryKey }); toast.success("تم حفظ خطة العمولات"); }, onError: e => toast.error(e.message) });
  const valid = commissionPlanSchema.safeParse(plan);
  const set = (config: object) => setPlan({ ...plan, config: { ...plan.config, ...config } } as CommissionPlan);
  const rows = useMemo(() => !valid.success ? [] : data.people.filter((x): x is { id: string; full_name: string | null } => !!x.id).map(person => { const perf = repPerformance(person.id, range.from, range.to, data); return { person, perf, result: computeCommission(valid.data, perf) }; }).filter(r => r.perf.sales > 0 || r.perf.collected > 0 || r.perf.visits > 0), [valid, data, range]);

  return <div className="grid gap-4">
    <section className="rounded-2xl border bg-card p-4 grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">نموذج العمولة للشركة</h3><Button size="sm" disabled={!valid.success || mutation.isPending} onClick={() => mutation.mutate()}>حفظ الخطة</Button></div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{(Object.keys(MODEL_LABEL) as CommissionModel[]).map(m => <button key={m} type="button" onClick={() => setPlan(savedPlan?.model === m ? savedPlan : DEFAULT_PLANS[m])} className={`rounded-xl border p-3 text-sm text-start ${plan.model === m ? "border-primary bg-primary/10 font-bold" : "bg-background"}`}>{MODEL_LABEL[m]}</button>)}</div>
      <p className="text-xs text-muted-foreground">الأرقام الظاهرة اقتراح مبدئي فقط — عدّل أي رقم أو نسبة بما يناسب شركتك.</p>
      {plan.model === "tiers" && <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3"><Num label="التارجت (جنيه)" value={plan.config.target} onChange={v => set({ target: v })} />
          <label className="grid gap-1 text-xs text-muted-foreground">تُحسب العمولة على<select className="h-9 rounded-md border bg-background px-2 text-sm" value={plan.config.basis} onChange={e => set({ basis: e.target.value })}><option value="total">كامل المبيعات</option><option value="excess">ما زاد عن التارجت فقط</option></select></label></div>
        {plan.config.tiers.map((t, i) => <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"><Num label="من نسبة تحقيق" suffix="%" value={t.from_pct} onChange={v => set({ tiers: plan.config.tiers.map((x, j) => j === i ? { ...x, from_pct: v } : x) })} /><Num label="نسبة العمولة" suffix="%" value={t.rate} onChange={v => set({ tiers: plan.config.tiers.map((x, j) => j === i ? { ...x, rate: v } : x) })} /><Button size="icon" variant="ghost" aria-label="حذف الشريحة" disabled={plan.config.tiers.length === 1} onClick={() => set({ tiers: plan.config.tiers.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button></div>)}
        <Button size="sm" variant="outline" className="w-fit" onClick={() => set({ tiers: [...plan.config.tiers, { from_pct: 150, rate: 4 }] })}><Plus className="size-4" />شريحة</Button>
      </div>}
      {plan.model === "kpi" && <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3"><Num label="وعاء العمولة من المبيعات" suffix="%" value={plan.config.pool_rate} onChange={v => set({ pool_rate: v })} /><Num label="أقل درجة أداء للصرف" suffix="%" value={plan.config.min_score} onChange={v => set({ min_score: v })} /></div>
        {plan.config.kpis.map((k, i) => <div key={i} className="grid grid-cols-[1.3fr_1fr_1fr_auto] items-end gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">المحدد<select className="h-9 rounded-md border bg-background px-2 text-sm" value={k.key} onChange={e => set({ kpis: plan.config.kpis.map((x, j) => j === i ? { ...x, key: e.target.value } : x) })}>{Object.entries(KPI_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <Num label="الوزن" suffix="%" value={k.weight} onChange={v => set({ kpis: plan.config.kpis.map((x, j) => j === i ? { ...x, weight: v } : x) })} />
          <Num label="المستهدف" value={k.target} onChange={v => set({ kpis: plan.config.kpis.map((x, j) => j === i ? { ...x, target: v } : x) })} />
          <Button size="icon" variant="ghost" aria-label="حذف المحدد" disabled={plan.config.kpis.length === 1} onClick={() => set({ kpis: plan.config.kpis.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button></div>)}
        {plan.config.kpis.length < 4 && <Button size="sm" variant="outline" className="w-fit" onClick={() => set({ kpis: [...plan.config.kpis, { key: "new_customers", weight: 0, target: 5 }] })}><Plus className="size-4" />محدد أداء</Button>}
        <p className="text-xs">مجموع الأوزان: {n(plan.config.kpis.reduce((s, k) => s + k.weight, 0))}%</p>
      </div>}
      {plan.model === "collection" && <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">طريقة الحساب<select className="h-9 rounded-md border bg-background px-2 text-sm" value={plan.config.mode} onChange={e => set({ mode: e.target.value })}><option value="on_collected">نسبة من المحصّل فعليًا</option><option value="gate">على المبيعات بشرط نسبة تحصيل</option></select></label>
        <Num label="نسبة العمولة" suffix="%" value={plan.config.rate} onChange={v => set({ rate: v })} />
        {plan.config.mode === "gate" && <Num label="أقل نسبة تحصيل للصرف" suffix="%" value={plan.config.gate_pct} onChange={v => set({ gate_pct: v })} />}
      </div>}
      {plan.model === "split" && <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Num label="وعاء الفريق من المبيعات" suffix="%" value={plan.config.rate} onChange={v => set({ rate: v })} /><Num label="حصة المندوب" suffix="%" value={plan.config.rep_share} onChange={v => set({ rep_share: v })} /><Num label="حصة المشرف" suffix="%" value={plan.config.supervisor_share} onChange={v => set({ supervisor_share: v })} /><Num label="حصة المدير" suffix="%" value={plan.config.manager_share} onChange={v => set({ manager_share: v })} /></div>
        <p className="text-xs">مجموع الحصص: {n(plan.config.rep_share + plan.config.supervisor_share + plan.config.manager_share)}%</p>
      </div>}
      {!valid.success && <p className="text-sm text-destructive">{valid.error.issues[0]?.message}</p>}
    </section>
    <section className="rounded-2xl border bg-card p-4 grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">احتساب العمولات للفترة</h3><DateRangePicker value={range} onChange={setRange} /></div>
      <p className="text-xs text-muted-foreground">المبيعات = الطلبات المسلَّمة فقط. الحساب للمراجعة ولا يُضاف للمرتبات تلقائيًا.</p>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">لا توجد حركات مبيعات في هذه الفترة.</p> :
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-muted-foreground text-xs"><th className="p-2 text-start">المندوب</th><th className="p-2 text-start">المبيعات</th><th className="p-2 text-start">المحصّل</th><th className="p-2 text-start">زيارات</th><th className="p-2 text-start">التحقيق</th><th className="p-2 text-start">العمولة</th><th className="p-2 text-start">ملاحظة</th></tr></thead>
          <tbody>{rows.map(({ person, perf, result }) => <tr key={person.id} className="border-t"><td className="p-2">{person.full_name}</td><td className="p-2">{n(perf.sales)}</td><td className="p-2">{n(perf.collected)}</td><td className="p-2">{perf.visits}</td><td className="p-2">{n(result.achievement)}%</td><td className="p-2 font-bold">{n(result.amount)}{result.shares && <div className="text-xs font-normal text-muted-foreground">مندوب {n(result.shares.rep)} · مشرف {n(result.shares.supervisor)} · مدير {n(result.shares.manager)}</div>}</td><td className="p-2 text-xs">{result.note}</td></tr>)}</tbody></table></div>}
      {rows.some(r => r.result.shares) && (() => { const people = data.people.filter((p): p is { id: string; full_name: string | null; manager_id?: string | null } => !!p.id).map(p => ({ id: p.id, manager_id: p.manager_id ?? null })); const { totals, unassigned } = splitRecipients(rows.filter(r => r.result.shares).map(r => ({ repId: r.person.id, shares: r.result.shares! })), people); return <div className="grid gap-2 rounded-xl bg-muted/40 p-3"><h4 className="text-sm font-bold">المستحق لكل شخص (المشرف = المدير المباشر للمندوب، والمدير = مدير المشرف)</h4>{[...totals].map(([id, v]) => <div key={id} className="flex justify-between text-sm"><span>{data.people.find(p => p.id === id)?.full_name ?? "موظف"}</span><span className="font-bold">{n(v)} ج</span></div>)}{unassigned > 0 && <p className="text-xs text-destructive">{n(unassigned)} ج بلا مستحق — حدد المدير المباشر للمندوبين في بيانات الموظفين.</p>}</div>; })()}
    </section>
  </div>;
}
