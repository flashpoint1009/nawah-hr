import { pageHead } from "@/lib/page-head";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Plus, Trash2, Wand2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { usePayPlans } from "@/hooks/use-hr-data";
import { PageHeader, Card } from "@/components/hr/AppShell";
import {
  draftToPlanRow, emptyDraft, previewPayslip, validateStep, WIZARD_STEPS,
  type WizardDraft,
} from "@/lib/pay-plan-wizard";
import type { PayPlanItem } from "@/lib/pay-plan-rules";

export const Route = createFileRoute("/_authenticated/pay-plans")({
  staticData: { sitemap: false },
  head: () => pageHead("خطط الأجور | نواة", "معالج خطط الأجور بخمس خطوات مع معاينة لحظية للحسابات"),
  component: PayPlansPage,
});

const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

function PayPlansPage() {
  const { data: me } = useMe();
  const plans = usePayPlans();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<WizardDraft>(() => emptyDraft(1));
  const [sample, setSample] = useState({ baseSalary: 6000, absentDays: 1, lateMinutes: 90, overtimeMinutes: 120 });

  const openWizard = () => {
    const nextNo = (plans.data ?? []).reduce((m, p) => Math.max(m, Number(p.plan_no) || 0), 0) + 1;
    setDraft(emptyDraft(nextNo));
    setStep(0);
    setOpen(true);
  };

  const errors = validateStep(draft, step);
  const preview = useMemo(() => previewPayslip(draft, sample), [draft, sample]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("hr_pay_plans").insert(draftToPlanRow(draft, me!.profile!.tenant_id) as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حفظ الخطة");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["hr_pay_plans"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("hr_pay_plans").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hr_pay_plans"] }),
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
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={openWizard}><Wand2 className="h-4 w-4" /> معالج خطة جديدة</Button>
              </DialogTrigger>
              <DialogContent dir="rtl" className="max-w-4xl">
                <DialogHeader><DialogTitle>خطة أجور جديدة — {WIZARD_STEPS[step]}</DialogTitle></DialogHeader>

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

                <div className="grid gap-6 md:grid-cols-[1fr_280px]">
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
                          <NumField label="سماح التأخير الشهري (دقيقة)" value={draft.monthly_late_grace_minutes} onChange={(v) => set("monthly_late_grace_minutes", v)} />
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
                        <div className="space-y-3 rounded-md border p-3">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <input type="checkbox" checked={draft.heavy_late_enabled} onChange={(e) => set("heavy_late_enabled", e.target.checked)} />
                            التأخير الجسيم (جزاء يوم عند تجاوز الحد بدون إذن)
                          </label>
                          {draft.heavy_late_enabled && (
                            <div className="grid gap-4 sm:grid-cols-2">
                              <NumField label="الحد (دقيقة)" value={draft.heavy_late_threshold_minutes} onChange={(v) => set("heavy_late_threshold_minutes", v)} />
                              <NumField label="الجزاء (أيام)" value={draft.heavy_late_unapproved_penalty} onChange={(v) => set("heavy_late_unapproved_penalty", v)} step={0.5} />
                            </div>
                          )}
                        </div>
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
                        </div>
                        <p className="text-xs text-muted-foreground">المعامل القانوني الشائع: 1.35 نهاري و1.7 ليلي (يوم العطلة يحتسب ضعف الأجر).</p>
                      </>
                    )}

                    {errors.length > 0 && (
                      <ul className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                        {errors.map((e) => <li key={e}>• {e}</li>)}
                      </ul>
                    )}
                  </div>

                  {/* Live preview */}
                  <Card className="h-fit space-y-3 p-4">
                    <div className="text-sm font-semibold">معاينة لحظية</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <NumField label="الراتب الأساسي" value={sample.baseSalary} onChange={(v) => setSample({ ...sample, baseSalary: Number(v) || 0 })} />
                      <NumField label="أيام غياب" value={sample.absentDays} onChange={(v) => setSample({ ...sample, absentDays: Number(v) || 0 })} />
                      <NumField label="دقائق تأخير" value={sample.lateMinutes} onChange={(v) => setSample({ ...sample, lateMinutes: Number(v) || 0 })} />
                      <NumField label="دقائق إضافي" value={sample.overtimeMinutes} onChange={(v) => setSample({ ...sample, overtimeMinutes: Number(v) || 0 })} />
                    </div>
                    <dl className="space-y-1 border-t pt-2 text-xs">
                      <Row k="الإجمالي" v={fmt(preview.engine.gross_salary)} />
                      <Row k="بدلات الخطة" v={`+ ${fmt(preview.items.earnings)}`} />
                      <Row k="إضافي" v={`+ ${fmt(preview.engine.overtime_earnings)}`} />
                      <Row k="خصم غياب" v={`− ${fmt(preview.engine.absence_deductions)}`} />
                      <Row k="خصم تأخير" v={`− ${fmt(preview.engine.late_deductions)}`} />
                      <Row k="خصومات الخطة" v={`− ${fmt(preview.items.deductions)}`} />
                      <Row k="تأمينات (موظف)" v={`− ${fmt(preview.engine.social_insurance_emp)}`} />
                      <Row k="ضريبة الدخل" v={`− ${fmt(preview.engine.income_tax)}`} />
                      <Row k="صندوق الشهداء والطوارئ" v={`− ${fmt(preview.engine.martyrs_fund + preview.engine.emergency_fund)}`} />
                    </dl>
                    <div className="flex items-center justify-between rounded-md bg-sidebar px-3 py-2 text-sidebar-accent-foreground">
                      <span className="text-xs">صافي الشهر</span>
                      <span className="num text-lg font-bold text-sidebar-primary">{fmt(preview.net)} ج.م</span>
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
                    <Button type="button" disabled={errors.length > 0 || save.isPending} onClick={() => save.mutate()}>
                      حفظ الخطة
                    </Button>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )
        }
      />

      <div className="overflow-x-auto rounded-lg border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-start font-medium">رقم</th>
              <th className="px-4 py-3 text-start font-medium">الاسم</th>
              <th className="px-4 py-3 text-start font-medium">أساس الصرف</th>
              <th className="px-4 py-3 text-start font-medium">الإضافي</th>
              <th className="px-4 py-3 text-start font-medium">سماح التأخير</th>
              <th className="px-4 py-3 text-start font-medium">اللائحة القانونية</th>
              {me?.isHr && <th className="w-12" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {plans.data?.map((p) => (
              <tr key={p.id} className="hover:bg-muted/50">
                <td className="num px-4 py-3">{p.plan_no}</td>
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3">{{ attendance: "حسب الحضور", monthly: "شهري", hourly: "بالساعة" }[p.pay_basis as string] ?? p.pay_basis}</td>
                <td className="num px-4 py-3">×{p.overtime_rate} / ليلي ×{p.overtime_night_rate}</td>
                <td className="num px-4 py-3">{p.monthly_late_grace_minutes} د</td>
                <td className="px-4 py-3 text-xs">
                  {[p.social_insurance_enabled && "تأمينات", p.income_tax_enabled && "ضريبة", p.medical_insurance_enabled && "طبي"].filter(Boolean).join(" · ") || "—"}
                </td>
                {me?.isHr && (
                  <td className="px-2">
                    <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => remove.mutate(p.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {plans.data?.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">لا توجد خطط بعد — ابدأ بمعالج خطة جديدة.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function NumField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </div>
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
