import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, CalendarDays, Gavel, RotateCcw, Save, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { usePayPlans, useShifts } from "@/hooks/use-hr-data";
import { useSubscription } from "@/hooks/use-subscription";
import { DEFAULT_POLICY, validatePolicy, WEEKDAY_LABELS, type CompanyPolicy } from "@/lib/company-policy";
import { payrollCycle } from "@/lib/payroll-cycle";

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  head: () => pageHead("إعدادات الشركة | نواة", "قواعد الحضور والتأخير والجزاءات والإجازات والراتب الخاصة بكل شركة في نواة."),
  component: SettingsPage,
});

const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

function SettingsPage() {
  const { data: me } = useMe();
  const { policy, saved, isLoading } = useCompanyPolicy();
  const subscription = useSubscription();
  const hasPayroll = subscription.has("payroll");
  const hasPlans = subscription.has("pay_plans");
  const canEdit = !!me?.isHr;
  const qc = useQueryClient();
  const [draft, setDraft] = useState<CompanyPolicy>(policy);
  useEffect(() => setDraft(policy), [policy]);
  const set = <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const errors = validatePolicy(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);

  const save = useMutation({
    mutationFn: async () => {
      if (errors.length) throw new Error(errors[0]);
      const { error } = await supabase.from("payroll_settings").upsert({
        tenant_id: me!.profile!.tenant_id, ...draft, updated_by: me!.user.id, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ إعدادات الشركة"); qc.invalidateQueries({ queryKey: ["payroll_settings"] }); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">جارٍ التحميل…</div>;

  return (
    <>
      <PageHeader
        title="إعدادات الشركة"
        subtitle={saved ? "القواعد دي بتتطبق على شركتك بس، وأي تعديل يسري على الطلبات والكشوف الجديدة" : "لسه بتستخدم القيم الافتراضية — عدّل واحفظ لتثبيت قواعد شركتك"}
        action={canEdit && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={!dirty} onClick={() => setDraft(policy)}><RotateCcw className="h-4 w-4" /> تراجع</Button>
            <Button size="sm" disabled={!dirty || errors.length > 0 || save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : "حفظ الإعدادات"}</Button>
          </div>
        )}
      />
      {errors.length > 0 && (
        <Card className="mb-4 border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {errors.map((e) => <div key={e}>• {e}</div>)}
        </Card>
      )}
      <Tabs defaultValue="attendance" dir="rtl">
        <TabsList className="mb-4 h-auto flex-wrap">
          <TabsTrigger value="attendance" className="gap-2"><CalendarClock className="h-4 w-4" /> الحضور والتأخير</TabsTrigger>
          <TabsTrigger value="penalties" className="gap-2"><Gavel className="h-4 w-4" /> الجزاءات</TabsTrigger>
          <TabsTrigger value="leave" className="gap-2"><CalendarDays className="h-4 w-4" /> الإجازات</TabsTrigger>
          {hasPayroll && <TabsTrigger value="salary" className="gap-2"><Wallet className="h-4 w-4" /> الراتب</TabsTrigger>}
        </TabsList>

        <TabsContent value="attendance"><AttendanceTab draft={draft} set={set} canEdit={canEdit} hasPlans={hasPlans} /></TabsContent>
        <TabsContent value="penalties"><PenaltiesTab draft={draft} set={set} canEdit={canEdit} hasPlans={hasPlans} /></TabsContent>
        <TabsContent value="leave"><LeaveTab draft={draft} set={set} canEdit={canEdit} /></TabsContent>
        {hasPayroll && <TabsContent value="salary"><SalaryTab draft={draft} set={set} canEdit={canEdit} /></TabsContent>}
      </Tabs>
    </>
  );
}

type TabProps = { draft: CompanyPolicy; set: <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => void; canEdit: boolean };

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function NumberField({ label, hint, value, onChange, step = 1, unit, disabled, def }: {
  label: string; hint?: string; value: number; onChange: (v: number) => void; step?: number; unit?: string; disabled?: boolean; def?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      <div className="flex items-center gap-2">
        <Input type="number" dir="ltr" className="num w-28" step={step} value={Number.isFinite(value) ? value : ""} disabled={disabled}
          onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} />
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>
      {(hint || def !== undefined) && (
        <p className="text-xs text-muted-foreground">{hint}{def !== undefined && value !== def ? `${hint ? " — " : ""}الافتراضي ${fmt(def)}` : ""}</p>
      )}
    </div>
  );
}

function AttendanceTab({ draft, set, canEdit, hasPlans }: TabProps & { hasPlans: boolean }) {
  const shifts = useShifts();
  const plans = usePayPlans();
  const toggleDay = (d: number) => set("weekend_days", draft.weekend_days.includes(d) ? draft.weekend_days.filter((x) => x !== d) : [...draft.weekend_days, d].sort());
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="أيام الراحة الأسبوعية" hint="أيام مدفوعة ومش بتتحسب غياب ولا يوم من غير بصمة">
        <div className="flex flex-wrap gap-2">
          {WEEKDAY_LABELS.map((l, d) => {
            const on = draft.weekend_days.includes(d);
            return (
              <button key={l} type="button" disabled={!canEdit} onClick={() => toggleDay(d)} aria-pressed={on}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"} disabled:opacity-60`}>
                {l}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="اليوم اللي مفيهوش أي تسجيل" hint="يوم عمل من غير بصمة ولا إجازة ولا مأمورية — للموظفين اللي مرتبهم بالحضور">
        <div className="flex items-center justify-between gap-4">
          <div className="text-sm">{draft.unrecorded_day_unpaid ? "يُخصم يوم واحد (من غير مضاعفة)" : "لا يُخصم — يتساب للمراجعة اليدوية"}</div>
          <Switch checked={draft.unrecorded_day_unpaid} disabled={!canEdit} onCheckedChange={(v) => set("unrecorded_day_unpaid", v)} />
        </div>
      </Section>
      <Section title="سماح التأخير اليومي (حسب الوردية)" hint="التأخير بيتحسب بعد دقائق السماح دي من بداية الوردية">
        <MiniTable head={["الوردية", "من", "إلى", "سماح يومي"]} rows={(shifts.data ?? []).map((s) => [s.name, s.start_time.slice(0, 5), s.end_time.slice(0, 5), `${s.grace_minutes} دقيقة`])} empty="لا توجد ورديات" />
        <Link to="/shifts" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">تعديل الورديات ←</Link>
      </Section>
      <Section title="خصم التأخير (حسب خطة الأجور)" hint="رصيد سماح شهري، وبعده كل دقيقة تأخير أو انصراف مبكر تُخصم بقيمة الدقيقة × المعامل">
        <MiniTable head={["الخطة", "سماح شهري", "خصم التأخير", "المعامل"]}
          rows={(plans.data ?? []).map((p) => [p.name, `${p.monthly_late_grace_minutes} دقيقة`, p.late_deduction_enabled ? "مفعّل" : "متوقف", `× ${fmt(Number(p.late_deduction_multiplier))}`])} empty="لا توجد خطط أجور" />
        {hasPlans && <Link to="/pay-plans" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">تعديل خطط الأجور ←</Link>}
      </Section>
    </div>
  );
}

function PenaltiesTab({ draft, set, canEdit, hasPlans }: TabProps & { hasPlans: boolean }) {
  const plans = usePayPlans();
  const seq = Array.from({ length: Math.max(4, draft.free_forgotten_punches + 2) }, (_, i) => i + 1);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="نسيان البصمة" hint="بيتحسب لكل موظف في الشهر، والجزاء بيظهر في كشف الرواتب في عمود «جزاءات»">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="مرات مسموحة من غير جزاء" unit="مرة / شهر" value={draft.free_forgotten_punches} def={DEFAULT_POLICY.free_forgotten_punches} disabled={!canEdit} onChange={(v) => set("free_forgotten_punches", v)} />
          <NumberField label="الجزاء لكل مرة بعدها" unit="يوم" step={0.25} value={draft.forgotten_punch_penalty_days} def={DEFAULT_POLICY.forgotten_punch_penalty_days} disabled={!canEdit} onChange={(v) => set("forgotten_punch_penalty_days", v)} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {seq.map((n) => {
            const pen = n <= draft.free_forgotten_punches ? 0 : draft.forgotten_punch_penalty_days;
            return (
              <div key={n} className={`rounded-xl border px-3 py-2 text-center text-xs ${pen ? "border-destructive/30 bg-destructive/5" : "bg-muted/40"}`}>
                <div className="text-muted-foreground">المرة {fmt(n)}</div>
                <div className="num font-semibold">{pen ? `${fmt(pen)} يوم` : "بدون جزاء"}</div>
              </div>
            );
          })}
        </div>
      </Section>
      <Section title="جزاءات الغياب والتأخير الكبير (حسب خطة الأجور)" hint="الغياب من غير إذن يُخصم بقيمة اليوم × معامل الغياب">
        <MiniTable head={["الخطة", "معامل الغياب", "تأخير كبير بعد", "جزاء بدون إذن"]}
          rows={(plans.data ?? []).map((p) => [p.name, `× ${fmt(Number(p.absence_deduction_multiplier))}`, p.heavy_late_enabled ? `${p.heavy_late_threshold_minutes} دقيقة` : "—", p.heavy_late_enabled ? `${fmt(Number(p.heavy_late_unapproved_penalty))} يوم` : "—"])} empty="لا توجد خطط أجور" />
        {hasPlans && <Link to="/pay-plans" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">تعديل خطط الأجور ←</Link>}
      </Section>
    </div>
  );
}

function LeaveTab({ draft, set, canEdit }: TabProps) {
  const example = useMemo(() => {
    const months = 12;
    // same as the database: the current month is credited once eligible
    const accruedMonths = months >= draft.annual_eligibility_months ? months - draft.annual_eligibility_months + 1 : 0;
    return { months, balance: accruedMonths * draft.annual_monthly_accrual };
  }, [draft]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="الإجازة الاعتيادية (السنوية)" hint="الرصيد بيتجمع شهريًا ويترحّل، والطلب بيتوزع تلقائي بين مدفوع وغير مدفوع">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="تبدأ بعد" unit="شهر من التعيين" value={draft.annual_eligibility_months} def={DEFAULT_POLICY.annual_eligibility_months} disabled={!canEdit} onChange={(v) => set("annual_eligibility_months", v)} />
          <NumberField label="الرصيد الشهري" unit="يوم / شهر" step={0.25} value={draft.annual_monthly_accrual} def={DEFAULT_POLICY.annual_monthly_accrual} disabled={!canEdit} onChange={(v) => set("annual_monthly_accrual", v)} />
          <NumberField label="أقصى حجز في الشهر" unit="يوم" step={0.5} value={draft.annual_monthly_limit} def={DEFAULT_POLICY.annual_monthly_limit} disabled={!canEdit} onChange={(v) => set("annual_monthly_limit", v)} />
          <NumberField label="مسموح بالسالب حتى" unit="يوم" step={0.5} hint="بعدها الأيام بتبقى غير مدفوعة وتتخصم من المرتب" value={draft.annual_borrow_limit} def={DEFAULT_POLICY.annual_borrow_limit} disabled={!canEdit} onChange={(v) => set("annual_borrow_limit", v)} />
        </div>
        <div className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
          مثال: موظف معين من {fmt(example.months)} شهر رصيده <b className="num">{fmt(example.balance)}</b> يوم، ويقدر يطلب لحد <b className="num">{fmt(example.balance + draft.annual_borrow_limit)}</b> يوم مدفوع.
        </div>
      </Section>
      <Section title="الإجازة العارضة" hint="بتتقبل تلقائي من غير موافقة طالما في الحدود">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="أقصى أيام متتالية" unit="يوم" value={draft.casual_max_consecutive} def={DEFAULT_POLICY.casual_max_consecutive} disabled={!canEdit} onChange={(v) => set("casual_max_consecutive", v)} />
          <NumberField label="الرصيد في السنة" unit="يوم / سنة" value={draft.casual_max_per_year} def={DEFAULT_POLICY.casual_max_per_year} disabled={!canEdit} onChange={(v) => set("casual_max_per_year", v)} />
        </div>
      </Section>
    </div>
  );
}

function SalaryTab({ draft, set, canEdit }: TabProps) {
  const sample = 6000;
  const day = sample / (draft.salary_day_divisor || 30);
  const hour = day / (draft.work_hours_per_day || 8);
  const ym = new Date().toISOString().slice(0, 7);
  const cycle = Number.isFinite(draft.cycle_start_day) && draft.cycle_start_day >= 1 && draft.cycle_start_day <= 28 ? payrollCycle(ym, draft.cycle_start_day) : null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="دورة الرواتب" hint="1 = الشهر الميلادي كامل. 25 = من يوم 25 في الشهر اللي فات لحد 24 في الشهر الحالي">
        <NumberField label="الدورة تبدأ يوم" unit="من كل شهر" value={draft.cycle_start_day} disabled={!canEdit} onChange={(v) => set("cycle_start_day", v)} />
        {cycle && <p className="mt-3 text-sm">مرتب الشهر ده: من <b className="num" dir="ltr">{cycle.from}</b> إلى <b className="num" dir="ltr">{cycle.to}</b></p>}
      </Section>
      <Section title="قيمة اليوم والساعة" hint="بتستخدم في خصم الغياب والجزاءات والتأخير وحساب الإضافي">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="قيمة اليوم = الراتب ÷" unit="يوم" value={draft.salary_day_divisor} def={DEFAULT_POLICY.salary_day_divisor} disabled={!canEdit} onChange={(v) => set("salary_day_divisor", v)} />
          <NumberField label="ساعات يوم العمل" unit="ساعة" step={0.5} value={draft.work_hours_per_day} def={DEFAULT_POLICY.work_hours_per_day} disabled={!canEdit} onChange={(v) => set("work_hours_per_day", v)} />
        </div>
        <div className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
          مثال: راتب <b className="num">{fmt(sample)}</b> ← اليوم <b className="num">{fmt(day)}</b> — الساعة <b className="num">{fmt(hour)}</b> — الدقيقة <b className="num">{fmt(hour / 60)}</b>
        </div>
      </Section>
      <Section title="مين بيتحسب بالحضور؟" hint="بيتحدد من ملف الموظف وخطة الأجور">
        <ul className="space-y-1 text-sm">
          <li>• الموظف «بالحضور»: بيتصرف له الأيام المدفوعة بس (حضور، تأخير، مأمورية، إجازة مدفوعة، الراحة الأسبوعية، العطلات).</li>
          <li>• الموظف «شهري» أو على خطة معفاة من الحضور: بياخد الشهر كامل.</li>
          <li>• صندوق الشهداء وصندوق الطوارئ: لا يُخصمان.</li>
        </ul>
      </Section>
    </div>
  );
}

function MiniTable({ head, rows, empty }: { head: string[]; rows: string[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted text-muted-foreground"><tr>{head.map((h) => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="num px-3 py-2">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
