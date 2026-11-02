import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Pencil, Plus, Trash2, Users, Wand2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { useEmployees, usePayPlans } from "@/hooks/use-hr-data";
import { PlanMembersDialog } from "./PlanMembersDialog";
import { PageHeader, Card } from "@/components/hr/AppShell";
import { Switch } from "@/components/ui/switch";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { AttendanceTab, LeaveTab, PenaltiesTab } from "./PolicyTabs";
import { LATE_GRACE_MODE_LABELS, WEEKDAY_LABELS, type CompanyPolicy } from "@/lib/company-policy";
import { PLAN_RULE_GROUPS, planOverrides, type PlanRuleGroup } from "@/lib/plan-policy";
import {
  draftToItemRows, draftToPlanRow, emptyDraft, planToDraft, previewPayslip, RULE_STEPS, validateStep, WIZARD_STEPS,
  type WizardDraft,
} from "@/lib/pay-plan-wizard";
import type { PayPlanItem } from "@/lib/pay-plan-rules";


const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

export function PayPlansPanel() {
  const { data: me } = useMe();
  const { policy: company } = useCompanyPolicy();
  const plans = usePayPlans();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<WizardDraft>(() => emptyDraft(1));
  const [sample, setSample] = useState({ baseSalary: 6000, absentDays: 1, lateMinutes: 90, overtimeMinutes: 120 });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [membersOf, setMembersOf] = useState<{ id: string; plan_no: number; name: string } | null>(null);
  const { data: emps } = useEmployees();
  const memberCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of emps ?? []) if (e.is_active && e.pay_plan_id) m.set(e.pay_plan_id, (m.get(e.pay_plan_id) ?? 0) + 1);
    return m;
  }, [emps]);

  const openWizard = () => {
    const nextNo = (plans.data ?? []).reduce((m, p) => Math.max(m, Number(p.plan_no) || 0), 0) + 1;
    setDraft(emptyDraft(nextNo, company));
    setEditingId(null);
    setStep(0);
    setOpen(true);
  };
  const openEdit = async (plan: NonNullable<typeof plans.data>[number]) => {
    const { data, error } = await supabase.from("hr_pay_plan_items").select("kind,label,amount,is_percent").eq("plan_id", plan.id);
    if (error) { toast.error(error.message); return; }
    setDraft(planToDraft(plan, (data ?? []) as PayPlanItem[], company));
    setEditingId(plan.id);
    setStep(0);
    setOpen(true);
  };

  const errors = validateStep(draft, step);
  const allErrors = WIZARD_STEPS.flatMap((label, i) => validateStep(draft, i).map((e) => `${label}: ${e}`));
  const preview = useMemo(() => previewPayslip(draft, sample), [draft, sample]);

  const save = useMutation({
    mutationFn: async () => {
      const row = draftToPlanRow(draft, me!.profile!.tenant_id);
      let id = editingId;
      if (id) {
        const { error } = await supabase.from("hr_pay_plans").update(row as never).eq("id", id);
        if (error) throw error;
        const del = await supabase.from("hr_pay_plan_items").delete().eq("plan_id", id);
        if (del.error) throw del.error;
      } else {
        const { data, error } = await supabase.from("hr_pay_plans").insert(row as never).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const items = draftToItemRows(draft, id!);
      if (items.length) {
        const { error } = await supabase.from("hr_pay_plan_items").insert(items);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "تم حفظ تعديلات الخطة — بتسري على الكشوف اللي هتتولد من دلوقتي" : "تم حفظ الخطة");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["hr_pay_plans"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const unlink = await supabase.from("profiles").update({ pay_plan_id: null }).eq("pay_plan_id", id);
      if (unlink.error) throw unlink.error;
      const { error } = await supabase.from("hr_pay_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["hr_pay_plans"] }); qc.invalidateQueries({ queryKey: ["employees"] }); },
    onError: (e) => toast.error(e.message),
  });

  const set = <K extends keyof WizardDraft>(k: K, v: WizardDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setItem = (kind: "allowances" | "deductions", i: number, patch: Partial<PayPlanItem>) =>
    setDraft((d) => ({ ...d, [kind]: d[kind].map((it, j) => (j === i ? { ...it, ...patch } : it)) }));

  return (
    <>
      <PageHeader
        title="خطط الأجور"
        subtitle="معالج بخمس خطوات: أساس الدفع، البدلات، الخصومات، الحسابات، الوقت الإضافي — مع معاينة لحظية"
        action={
          me?.isHr && (
            <Button onClick={openWizard}><Wand2 className="h-4 w-4" /> معالج خطة جديدة</Button>
          )
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
              <DialogContent dir="rtl" className="max-h-[92vh] max-w-5xl overflow-y-auto">
                <DialogHeader><DialogTitle>{editingId ? `تعديل خطة ${draft.plan_no} — ${draft.name}` : "خطة أجور جديدة"} — {WIZARD_STEPS[step]}</DialogTitle></DialogHeader>

                {/* Stepper */}
                <ol className="flex flex-wrap gap-1 border-b pb-3">
                  {WIZARD_STEPS.map((label, i) => (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => setStep(i)}
                        className={`rounded-full px-3 py-1 text-xs font-medium ${i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-secondary text-success" : "bg-muted text-muted-foreground"}`}
                      >
                        {i + 1}. {label}
                      </button>
                    </li>
                  ))}
                </ol>

                <div className={`grid gap-6 ${step in RULE_STEPS ? "" : "md:grid-cols-[1fr_280px]"}`}>
                  {/* Step body */}
                  <div className="min-h-[320px] space-y-4">
                    {step === 0 && (
                      <>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label>اسم الخطة</Label>
                            <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="مثال: خطة عمال الإنتاج" />
                          </div>
                          <div className="space-y-1.5">
                            <Label>رقم الخطة</Label>
                            <Input type="number" min={1} value={draft.plan_no} onChange={(e) => set("plan_no", Number(e.target.value))} />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>أساس الصرف</Label>
                          <select
                            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={draft.pay_basis}
                            onChange={(e) => set("pay_basis", e.target.value as WizardDraft["pay_basis"])}
                          >
                            <option value="attendance">حسب الحضور (خصم غياب وتأخير)</option>
                            <option value="monthly">شهري ثابت</option>
                            <option value="hourly">بالساعة</option>
                          </select>
                        </div>
                        <div className="space-y-2 rounded-md border p-3">
                          <div className="text-sm font-medium">اللائحة القانونية المصرية</div>
                          {([
                            ["social_insurance_enabled", "تأمينات اجتماعية (11% موظف / 18.75% شركة)"],
                            ["income_tax_enabled", "ضريبة كسب العمل (شرائح 2026)"],
                            ["medical_insurance_enabled", "تأمين طبي"],
                          ] as const).map(([k, label]) => (
                            <label key={k} className="flex items-center gap-2 text-sm">
                              <input type="checkbox" checked={draft[k]} onChange={(e) => set(k, e.target.checked)} />
                              {label}
                            </label>
                          ))}
                          {draft.medical_insurance_enabled && (
                            <div className="mt-2 grid grid-cols-[1fr_150px] items-end gap-2 rounded-md bg-muted/50 p-2">
                              <NumField label={draft.medical_insurance_is_percent ? "نسبة التأمين الطبي %" : "قيمة التأمين الطبي (ج.م / شهر)"} value={draft.medical_insurance_amount} step={draft.medical_insurance_is_percent ? 0.25 : 10} onChange={(v) => set("medical_insurance_amount", v)} />
                              <div className="space-y-1.5">
                                <Label className="text-xs">النوع</Label>
                                <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={draft.medical_insurance_is_percent ? "percent" : "fixed"}
                                  onChange={(e) => set("medical_insurance_is_percent", e.target.value === "percent")}>
                                  <option value="fixed">مبلغ ثابت</option>
                                  <option value="percent">% من الأساسي</option>
                                </select>
                              </div>
                              <p className="col-span-2 text-[11px] text-muted-foreground">بيتخصم من صافي الراتب ويظهر في عمود «تامين طبي» في كشف الرواتب.</p>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {(step === 1 || step === 2) && (
                      <ItemEditor
                        kind={step === 1 ? "allowances" : "deductions"}
                        items={step === 1 ? draft.allowances : draft.deductions}
                        onAdd={() =>
                          set(step === 1 ? "allowances" : "deductions", [
                            ...(step === 1 ? draft.allowances : draft.deductions),
                            { kind: step === 1 ? "earning" : "deduction", label: "", amount: 0, is_percent: false },
                          ])
                        }
                        onChange={(i, patch) => setItem(step === 1 ? "allowances" : "deductions", i, patch)}
                        onRemove={(i) =>
                          set(
                            step === 1 ? "allowances" : "deductions",
                            (step === 1 ? draft.allowances : draft.deductions).filter((_, j) => j !== i),
                          )
                        }
                      />
                    )}

                    {step === 3 && (
                      <>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={draft.attendance_exempt} onChange={(e) => set("attendance_exempt", e.target.checked)} />
                          معفى من قواعد الحضور (لا خصم غياب أو تأخير)
                        </label>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-xs">أذونات التأخير المجانية/شهر (فارغ = بلا حد)</Label>
                            <Input
                              type="number"
                              min={0}
                              value={draft.late_permissions_per_month ?? ""}
                              onChange={(e) => set("late_permissions_per_month", e.target.value === "" ? null : Number(e.target.value))}
                            />
                          </div>
                          <NumField label="معامل خصم التأخير" value={draft.late_deduction_multiplier} onChange={(v) => set("late_deduction_multiplier", v)} step={0.05} />
                          <NumField label="معامل خصم الغياب" value={draft.absence_deduction_multiplier} onChange={(v) => set("absence_deduction_multiplier", v)} step={0.5} />
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={draft.late_deduction_enabled} onChange={(e) => set("late_deduction_enabled", e.target.checked)} />
                          تفعيل خصم التأخير
                        </label>
                        <p className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                          السماح (يومي أو شهري) وطريقة خصم التأخير وشرائحه بتيجي من إعدادات الشركة، إلا لو حددت للخطة قواعد خاصة في خطوتي «الحضور والراحة» و«الجزاءات».
                        </p>
                      </>
                    )}

                    {step === 4 && (
                      <>
                        <div className="flex gap-6">
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={draft.overtime_early} onChange={(e) => set("overtime_early", e.target.checked)} />
                            إضافي قبل الدوام
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={draft.overtime_after} onChange={(e) => set("overtime_after", e.target.checked)} />
                            إضافي بعد الدوام
                          </label>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <NumField label="معامل الإضافي النهاري" value={draft.overtime_rate} onChange={(v) => set("overtime_rate", v)} step={0.05} />
                          <NumField label="معامل الإضافي الليلي" value={draft.overtime_night_rate} onChange={(v) => set("overtime_night_rate", v)} step={0.05} />
                          <NumField label="معامل إضافي الراحات والعطلات الرسمية" value={draft.overtime_rest_rate} onChange={(v) => set("overtime_rest_rate", v)} step={0.05} />
                        </div>
                        <p className="text-xs text-muted-foreground">المعامل القانوني الشائع: 1.35 نهاري و1.7 ليلي و2 لأيام الراحة والعطلات — كلها قابلة للتعديل حسب قواعد شركتك.</p>
                      </>
                    )}

                    {step in RULE_STEPS && (
                      <RuleStep group={RULE_STEPS[step as keyof typeof RULE_STEPS]} draft={draft} setDraft={setDraft} company={company} />
                    )}

                    {errors.length > 0 && (
                      <ul className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                        {errors.map((e) => <li key={e}>• {e}</li>)}
                      </ul>
                    )}
                  </div>

                  {/* Live preview */}
                  <Card className={`h-fit space-y-3 p-4 ${step in RULE_STEPS ? "hidden" : ""}`}>
                    <div className="text-sm font-semibold">معاينة لحظية</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <NumField label="الراتب الأساسي" value={sample.baseSalary} onChange={(v) => setSample({ ...sample, baseSalary: Number(v) || 0 })} />
                      <NumField label="أيام غياب" value={sample.absentDays} onChange={(v) => setSample({ ...sample, absentDays: Number(v) || 0 })} />
                      <NumField label="دقائق تأخير" value={sample.lateMinutes} onChange={(v) => setSample({ ...sample, lateMinutes: Number(v) || 0 })} />
                      <NumField label="دقائق إضافي" value={sample.overtimeMinutes} onChange={(v) => setSample({ ...sample, overtimeMinutes: Number(v) || 0 })} />
                    </div>
                    <dl className="space-y-1 border-t pt-2 text-xs">
                      <Row k="الإجمالي" v={fmt(preview.engine.gross_salary)} />
                      <Row k="بدلات الخطة" v={`+ ${fmt(preview.engine.bonuses)}`} />
                      <Row k="إضافي" v={`+ ${fmt(preview.engine.overtime_earnings)}`} />
                      <Row k="خصم غياب" v={`− ${fmt(preview.engine.absence_deductions)}`} />
                      <Row k="خصم تأخير" v={`− ${fmt(preview.engine.late_deductions)}`} />
                      <Row k="خصومات الخطة" v={`− ${fmt(preview.engine.other_deductions)}`} />
                      <Row k="تأمين طبي" v={`− ${fmt(preview.engine.medical_insurance)}`} />
                      <Row k="تأمينات (موظف)" v={`− ${fmt(preview.engine.social_insurance_emp)}`} />
                      <Row k="ضريبة الدخل" v={`− ${fmt(preview.engine.income_tax)}`} />
                    </dl>
                    <div className="flex items-center justify-between rounded-md bg-hero px-3 py-2 text-primary-foreground">
                      <span className="text-xs">صافي الشهر</span>
                      <span className="num text-lg font-bold text-gold">{fmt(preview.net)} ج.م</span>
                    </div>
                  </Card>
                </div>

                {/* Nav */}
                <div className="flex items-center justify-between border-t pt-3">
                  <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
                    <ArrowRight className="h-4 w-4" /> السابق
                  </Button>
                  {step < WIZARD_STEPS.length - 1 ? (
                    <Button type="button" disabled={errors.length > 0} onClick={() => setStep(step + 1)}>
                      التالي <ArrowLeft className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button type="button" disabled={allErrors.length > 0 || save.isPending} onClick={() => save.mutate()}>
                      {editingId ? "حفظ التعديلات" : "حفظ الخطة"}
                    </Button>
                  )}
                </div>
                {step === WIZARD_STEPS.length - 1 && allErrors.length > 0 && (
                  <p className="text-xs text-destructive">لازم تصلّح الأول: {allErrors[0]}</p>
                )}
                {editingId && (
                  <p className="text-xs text-muted-foreground">تقدر تنقل بين الخطوات من فوق، والحفظ متاح من آخر خطوة.</p>
                )}
              </DialogContent>
      </Dialog>
      <PlanMembersDialog plan={membersOf} plans={(plans.data ?? []).map((p) => ({ id: p.id, plan_no: p.plan_no, name: p.name }))} onClose={() => setMembersOf(null)} />

      <div className="overflow-x-auto rounded-lg border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-start font-medium">رقم</th>
              <th className="px-4 py-3 text-start font-medium">الاسم</th>
              <th className="px-4 py-3 text-start font-medium">أساس الصرف</th>
              <th className="px-4 py-3 text-start font-medium">الإضافي</th>
              <th className="px-4 py-3 text-start font-medium">خصم التأخير</th>
              <th className="px-4 py-3 text-start font-medium">اللائحة القانونية</th>
              <th className="px-4 py-3 text-start font-medium">قواعد خاصة</th>
              <th className="px-4 py-3 text-start font-medium">الموظفون</th>
              {me?.isHr && <th className="w-32" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {plans.data?.map((p) => (
              <tr key={p.id} className="hover:bg-muted/50">
                <td className="num px-4 py-3">{p.plan_no}</td>
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3">{{ attendance: "حسب الحضور", monthly: "شهري", hourly: "بالساعة" }[p.pay_basis as string] ?? p.pay_basis}</td>
                <td className="num px-4 py-3">×{p.overtime_rate} / ليلي ×{p.overtime_night_rate} / راحات ×{p.overtime_rest_rate}</td>
                <td className="num px-4 py-3">{p.late_deduction_enabled ? `× ${p.late_deduction_multiplier}` : "متوقف"}</td>
                <td className="px-4 py-3 text-xs">
                  {[p.social_insurance_enabled && "تأمينات", p.income_tax_enabled && "ضريبة",
                    p.medical_insurance_enabled && `طبي ${p.medical_insurance_is_percent ? `${p.medical_insurance_amount}%` : `${fmt(Number(p.medical_insurance_amount))} ج.م`}`].filter(Boolean).join(" · ") || "—"}
                </td>
                <td className="px-4 py-3 text-xs">{ruleSummary(p)}</td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => setMembersOf(p)} className="num inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary hover:bg-secondary/70">
                    <Users className="h-3.5 w-3.5" /> {fmt(memberCount.get(p.id) ?? 0)}
                  </button>
                </td>
                {me?.isHr && (
                  <td className="px-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`تعديل خطة ${p.name}`} onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label={`موظفو خطة ${p.name}`} onClick={() => setMembersOf(p)}><Users className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label={`حذف خطة ${p.name}`} onClick={() => {
                        const n = memberCount.get(p.id) ?? 0;
                        if (confirm(n ? `الخطة عليها ${n} موظف — هيتشالوا من الخطة. متأكد؟` : "حذف الخطة؟")) remove.mutate(p.id);
                      }}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {plans.data?.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">لا توجد خطط بعد — ابدأ بمعالج خطة جديدة.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NumField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium">{label}</span>
      <Input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="num font-medium">{v}</dd>
    </div>
  );
}

function ItemEditor({
  kind, items, onAdd, onChange, onRemove,
}: {
  kind: "allowances" | "deductions";
  items: PayPlanItem[];
  onAdd: () => void;
  onChange: (i: number, patch: Partial<PayPlanItem>) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">{kind === "allowances" ? "بدلات ثابتة تضاف للراتب" : "خصومات ثابتة تُقتطع من الراتب"}</div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd}><Plus className="h-3.5 w-3.5" /> بند</Button>
      </div>
      {items.length === 0 && <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">لا بنود بعد — أضف بدل مواصلات أو خصم زي مثلاً.</p>}
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_110px_110px_36px] items-end gap-2">
          <div className="space-y-1">
            <Label className="text-xs">اسم البند</Label>
            <Input value={it.label} onChange={(e) => onChange(i, { label: e.target.value })} placeholder={kind === "allowances" ? "بدل مواصلات" : "خصم زي"} />
          </div>
          <NumField label="القيمة" value={it.amount} onChange={(v) => onChange(i, { amount: Number(v) })} />
          <div className="space-y-1">
            <Label className="text-xs">النوع</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={it.is_percent ? "percent" : "fixed"}
              onChange={(e) => onChange(i, { is_percent: e.target.value === "percent" })}
            >
              <option value="fixed">مبلغ ثابت</option>
              <option value="percent">% من الأساسي</option>
            </select>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="حذف البند" onClick={() => onRemove(i)}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">هذه البنود تظهر في المعاينة اللحظية وتُستخدم كمرجع عند ترحيل المسير.</p>
    </div>
  );
}

const GROUP_LABELS: Record<PlanRuleGroup, string> = { attendance: "الحضور والراحة", penalties: "الجزاءات", leave: "الإجازات" };
const days = (d: number[]) => (d.length ? d.map((x) => WEEKDAY_LABELS[x]).join(" و") : "مفيش");

function ruleSummary(p: Record<string, unknown>) {
  const o = planOverrides(p);
  const on = (Object.keys(o) as PlanRuleGroup[]).filter((g) => o[g]);
  if (!on.length) return <span className="text-muted-foreground">زي الشركة</span>;
  const weekend = Array.isArray(p["weekend_days"]) ? `راحة: ${days(p["weekend_days"] as number[])}` : null;
  return <span>{[weekend, ...on.filter((g) => g !== "attendance" || !weekend).map((g) => GROUP_LABELS[g])].filter(Boolean).join(" · ")}</span>;
}

/** A plan rule group: follow the company settings, or set the plan's own rules with the same controls as the settings screen. */
function RuleStep({ group, draft, setDraft, company }: {
  group: PlanRuleGroup; draft: WizardDraft; setDraft: (f: (d: WizardDraft) => WizardDraft) => void; company: CompanyPolicy;
}) {
  const on = draft.overrides[group];
  const setRule = <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => setDraft((d) => ({ ...d, rules: { ...d.rules, [k]: v } }));
  const toggle = (v: boolean) => setDraft((d) => {
    const reset = Object.fromEntries(PLAN_RULE_GROUPS[group].map((k) => [k, k === "default_shift_id" ? null : company[k]]));
    return { ...d, overrides: { ...d.overrides, [group]: v }, rules: v ? d.rules : { ...d.rules, ...reset } };
  });
  const summary: Record<PlanRuleGroup, string> = {
    attendance: `أيام الراحة: ${days(company.weekend_days)} · سماح التأخير: ${LATE_GRACE_MODE_LABELS[company.late_grace_mode].title}`,
    penalties: `خصم التأخير ${company.late_deduction_method === "tiers" ? "بالشرائح" : "بالدقيقة"} · نسيان البصمة: ${company.free_forgotten_punches} مرات من غير جزاء`,
    leave: `الاعتيادية ${company.annual_monthly_accrual} يوم/شهر بعد ${company.annual_eligibility_months} شهور · العارضة ${company.casual_max_per_year} أيام/سنة`,
  };
  const props = { draft: draft.rules, set: setRule, canEdit: true, hasPlans: true, scope: "plan" as const };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/30 p-3">
        <div>
          <div className="text-sm font-semibold">{on ? `${GROUP_LABELS[group]}: قواعد خاصة بالخطة دي` : `${GROUP_LABELS[group]}: نفس قواعد الشركة`}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{on ? "موظفين الخطة بس هيمشوا على القواعد اللي تحت" : summary[group]}</div>
        </div>
        <label className="flex shrink-0 items-center gap-3 whitespace-nowrap text-xs font-medium">
          <span>قواعد خاصة</span> <Switch checked={on} onCheckedChange={toggle} aria-label={`قواعد ${GROUP_LABELS[group]} خاصة بالخطة`} />
        </label>
      </div>
      {on && (group === "attendance" ? <AttendanceTab {...props} /> : group === "penalties" ? <PenaltiesTab {...props} /> : <LeaveTab {...props} />)}
    </div>
  );
}
