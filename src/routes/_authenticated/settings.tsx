import { pageHead } from "@/lib/page-head";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarClock, CalendarDays, Clock, Gavel, Layers, Link2, Pencil, Plus, RefreshCw, RotateCcw, Save, ShieldCheck, Smartphone, Trash2, Wallet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { ShiftsPanel } from "@/components/hr/settings/ShiftsPanel";
import { SitesPanel } from "@/components/hr/settings/SitesPanel";
import { HolidaysPanel } from "@/components/hr/settings/HolidaysPanel";
import { StatutoryPanel } from "@/components/hr/settings/StatutoryPanel";
import { PayPlansPanel } from "@/components/hr/settings/PayPlansPanel";
import { DevicesPanel } from "@/components/hr/settings/DevicesPanel";
import { HrPermissionsPanel } from "@/components/hr/settings/HrPermissionsPanel";
import { PolicyLinksDialog } from "@/components/hr/settings/PolicyLinksDialog";
import { useWorkPolicies, usePolicyFor } from "@/hooks/use-work-policies";
import { effectivePolicy, pickWorkPolicyFields } from "@/lib/work-policy";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { todayCairo, useEmployees, usePayPlans, useShifts } from "@/hooks/use-hr-data";
import { useSubscription } from "@/hooks/use-subscription";
import {
  DEFAULT_POLICY, EARLY_LEAVE_MODE_LABELS, LATE_GRACE_MODE_LABELS, validatePolicy, WEEKDAY_LABELS,
  type CompanyPolicy, type EarlyLeaveMode, type LateGraceMode,
} from "@/lib/company-policy";
import { chargeableLateness, dayLateness } from "@/lib/lateness-policy";
import { payrollCycle, payrollMonthOf } from "@/lib/payroll-cycle";
import type { DateRange } from "@/lib/date-range";

const TABS = ["attendance", "shifts", "penalties", "leave", "salary", "devices", "access"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (TABS.includes(s["tab"] as Tab) ? { tab: s["tab"] as Tab } : {}),
  head: () => pageHead("إعدادات الشركة | نواة", "مركز واحد لكل إعدادات الشركة: الحضور والتأخير والورديات والجزاءات والإجازات والرواتب والأجهزة والصلاحيات."),
  component: SettingsPage,
});

const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

function SettingsPage() {
  const { data: me } = useMe();
  const { tab = "attendance" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { policy, saved, isLoading } = useCompanyPolicy();
  const subscription = useSubscription();
  const hasPayroll = subscription.has("payroll");
  const hasPlans = subscription.has("pay_plans");
  const canEdit = !!me?.isHr;
  const qc = useQueryClient();
  const workPolicies = useWorkPolicies();
  const [editing, setEditing] = useState<string>("company");
  const editingRow = workPolicies.data?.find((w) => w.id === editing) ?? null;
  const isNamed = !!editingRow;
  const base = useMemo(() => (editingRow ? effectivePolicy(policy, editingRow) : policy), [editingRow, policy]);
  const [draft, setDraft] = useState<CompanyPolicy>(base);
  useEffect(() => setDraft(base), [base]);
  const set = <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const errors = validatePolicy(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);

  const save = useMutation({
    mutationFn: async () => {
      if (errors.length) throw new Error(errors[0]);
      if (editingRow) {
        const fields = pickWorkPolicyFields(draft);
        const { error } = await supabase.from("hr_work_policies").update({
          ...fields, late_tiers: fields.late_tiers as unknown as Json,
          default_shift_id: draft.default_shift_id === policy.default_shift_id && !editingRow.default_shift_id ? null : draft.default_shift_id,
        }).eq("id", editingRow.id);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from("payroll_settings").upsert({
        tenant_id: me!.profile!.tenant_id, ...draft, late_tiers: draft.late_tiers as unknown as Json,
        updated_by: me!.user.id, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editingRow ? `تم حفظ سياسة «${editingRow.name}»` : "تم حفظ إعدادات الشركة");
      qc.invalidateQueries({ queryKey: [editingRow ? "hr_work_policies" : "payroll_settings"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const switchTo = (id: string) => {
    if (dirty && !confirm("في تعديلات ما اتحفظتش — تتجاهلها وتفتح سياسة تانية؟")) return;
    setEditing(id);
  };

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">جارٍ التحميل…</div>;
  const active: Tab = tab === "salary" && !hasPayroll ? "attendance" : tab;
  const props: TabProps = { draft, set, canEdit, hasPlans, isNamed };
  const policyTab = active === "attendance" || active === "penalties" || active === "leave";

  return (
    <>
      <PageHeader
        title="إعدادات الشركة"
        subtitle={saved ? "كل قواعد شركتك في مكان واحد — أي تعديل يسري على الطلبات والكشوف الجديدة" : "لسه بتستخدم القيم الافتراضية — عدّل واحفظ لتثبيت قواعد شركتك"}
      />
      <Tabs value={active} onValueChange={(v) => navigate({ search: { tab: v as Tab }, replace: true })} dir="rtl">
        <TabsList className="mb-5 h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
          <TabsTrigger value="attendance" className="gap-2"><CalendarClock className="h-4 w-4" /> الحضور والتأخير</TabsTrigger>
          <TabsTrigger value="shifts" className="gap-2"><Clock className="h-4 w-4" /> الورديات والمواقع</TabsTrigger>
          <TabsTrigger value="penalties" className="gap-2"><Gavel className="h-4 w-4" /> الجزاءات والخصومات</TabsTrigger>
          <TabsTrigger value="leave" className="gap-2"><CalendarDays className="h-4 w-4" /> الإجازات والعطلات</TabsTrigger>
          {hasPayroll && <TabsTrigger value="salary" className="gap-2"><Wallet className="h-4 w-4" /> الرواتب والخطط</TabsTrigger>}
          <TabsTrigger value="devices" className="gap-2"><Smartphone className="h-4 w-4" /> الأجهزة</TabsTrigger>
          <TabsTrigger value="access" className="gap-2"><ShieldCheck className="h-4 w-4" /> الصلاحيات</TabsTrigger>
        </TabsList>

        {policyTab && (
          <WorkPolicyBar editing={editing} onSwitch={switchTo} canEdit={canEdit} draft={draft} rows={workPolicies.data ?? []}
            onCreated={(id) => setEditing(id)} onDeleted={() => setEditing("company")} />
        )}

        {errors.length > 0 && (
          <Card className="mb-4 border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            {errors.map((e) => <div key={e}>• {e}</div>)}
          </Card>
        )}

        <TabsContent value="attendance"><AttendanceTab {...props} policy={policy} dirty={dirty} /></TabsContent>
        <TabsContent value="shifts" className="space-y-8"><ShiftsPanel /><SitesPanel /></TabsContent>
        <TabsContent value="penalties"><PenaltiesTab {...props} /></TabsContent>
        <TabsContent value="leave" className="space-y-8"><LeaveTab {...props} /><HolidaysPanel /></TabsContent>
        {hasPayroll && (
          <TabsContent value="salary" className="space-y-8">
            {isNamed && <Card className="p-3 text-sm text-muted-foreground">دورة الرواتب وقيمة اليوم واحدة للشركة كلها — اللي تحت هي إعدادات الشركة.</Card>}
            <SalaryTab {...props} draft={isNamed ? policy : draft} canEdit={canEdit && !isNamed} />
            {hasPlans && <PayPlansPanel />}
            <StatutoryPanel />
          </TabsContent>
        )}
        <TabsContent value="devices"><DevicesPanel /></TabsContent>
        <TabsContent value="access"><HrPermissionsPanel /></TabsContent>
      </Tabs>

      {canEdit && dirty && (
        <div className="fixed inset-x-0 bottom-16 z-40 flex justify-center px-4 md:bottom-6 md:pr-64">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card">
            <span className="text-sm font-medium">{editingRow ? `تعديلات على سياسة «${editingRow.name}» لسه ما اتحفظتش` : "عندك تعديلات على قواعد الشركة لسه ما اتحفظتش"}</span>
            <Button variant="outline" size="sm" onClick={() => setDraft(policy)}><RotateCcw className="h-4 w-4" /> تراجع</Button>
            <Button size="sm" disabled={errors.length > 0 || save.isPending} onClick={() => save.mutate()}>
              <Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

type TabProps = {
  draft: CompanyPolicy;
  set: <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => void;
  canEdit: boolean;
  hasPlans: boolean;
  isNamed?: boolean;
};

function Section({ title, hint, children, className = "" }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={`p-5 ${className}`}>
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

function ChoiceCards<T extends string>({ value, options, onChange, disabled }: {
  value: T; options: { value: T; title: string; hint: string }[]; onChange: (v: T) => void; disabled?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" disabled={disabled} aria-pressed={on} onClick={() => onChange(o.value)}
            className={`rounded-xl border p-3 text-start transition-colors disabled:opacity-60 ${on ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-muted"}`}>
            <div className={`text-sm font-semibold ${on ? "text-primary" : ""}`}>{o.title}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">{o.hint}</div>
          </button>
        );
      })}
    </div>
  );
}

const selectCls = "h-9 rounded-md border bg-background px-3 text-sm disabled:opacity-60";

function AttendanceTab({ draft, set, canEdit, policy, dirty, isNamed }: TabProps & { policy: CompanyPolicy; dirty: boolean }) {
  const shifts = useShifts();
  const { data: emps } = useEmployees();
  const toggleDay = (d: number) => set("weekend_days", draft.weekend_days.includes(d) ? draft.weekend_days.filter((x) => x !== d) : [...draft.weekend_days, d].sort());
  const noShift = (emps ?? []).filter((e) => e.is_active && !e.shift_id).length;
  const sampleShift = shifts.data?.find((s) => s.id === draft.default_shift_id) ?? shifts.data?.[0] ?? { start_time: "09:00", end_time: "17:00", grace_minutes: 15, is_overnight: false };
  const usesPool = draft.late_grace_mode === "monthly" || draft.late_grace_mode === "daily_monthly";
  const usesDaily = draft.late_grace_mode === "daily" || draft.late_grace_mode === "daily_monthly";

  const example = useMemo(() => {
    const ins = ["09:10", "09:25", "09:40", "09:05", "10:00"];
    const days = ins.map((t, i) => ({ date: `2026-01-0${i + 1}`, time: t, ...dayLateness(t, null, sampleShift, draft.late_grace_mode) }));
    const charge = chargeableLateness(days.map((d) => ({ date: d.date, late_minutes: d.late })), draft);
    return { days, charge };
  }, [draft, sampleShift]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="سياسة سماح التأخير" hint="كل شركة بتختار طريقتها — والتأخير بيتحسب من بداية وردية الموظف" className="lg:col-span-2">
        <ChoiceCards<LateGraceMode> value={draft.late_grace_mode} disabled={!canEdit} onChange={(v) => set("late_grace_mode", v)}
          options={(Object.keys(LATE_GRACE_MODE_LABELS) as LateGraceMode[]).map((k) => ({ value: k, ...LATE_GRACE_MODE_LABELS[k] }))} />
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {usesPool ? (
            <NumberField label="رصيد السماح الشهري" unit="دقيقة / دورة" hint="بعد ما يخلص، أي دقيقة تأخير تتخصم" value={draft.late_monthly_grace_minutes}
              def={DEFAULT_POLICY.late_monthly_grace_minutes} disabled={!canEdit} onChange={(v) => set("late_monthly_grace_minutes", v)} />
          ) : (
            <p className="self-center text-sm text-muted-foreground">مفيش رصيد شهري في الطريقة دي.</p>
          )}
          <div className="space-y-1.5">
            <Label className="text-sm">السماح اليومي</Label>
            <p className="text-sm">{usesDaily ? "من الوردية (دقائق السماح في كل وردية)" : "مش مستخدم — التأخير من أول دقيقة بعد بداية الوردية"}</p>
          </div>
        </div>
        <div className="mt-5 rounded-xl bg-muted/50 p-3 text-sm">
          <div className="mb-2 font-medium">مثال على وردية {String(sampleShift.start_time).slice(0, 5)} بسماح {sampleShift.grace_minutes} دقيقة:</div>
          <div className="flex flex-wrap gap-2">
            {example.days.map((d) => (
              <div key={d.date} className={`rounded-lg border bg-card px-2.5 py-1.5 text-center text-xs ${d.late ? "border-destructive/30" : ""}`}>
                <div className="num text-muted-foreground" dir="ltr">{d.time}</div>
                <div className="num font-semibold">{d.late ? `${fmt(d.late)} د` : "مفيش"}</div>
              </div>
            ))}
          </div>
          <p className="mt-2">
            إجمالي التأخير <b className="num">{fmt(example.days.reduce((s, d) => s + d.late, 0))}</b> دقيقة
            {usesPool && <> — اتغطى منه بالرصيد <b className="num">{fmt(example.charge.excused)}</b></>}
            {" "}← يتخصم {draft.late_deduction_method === "tiers" ? <b className="num">{fmt(example.charge.tierDays)} يوم</b> : <b className="num">{fmt(example.charge.minutes)} دقيقة</b>}
          </p>
        </div>
      </Section>

      <Section title="الانصراف المبكر" hint="الدقائق قبل نهاية الوردية">
        <div className="space-y-2">
          {(Object.keys(EARLY_LEAVE_MODE_LABELS) as EarlyLeaveMode[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="early" className="accent-primary" checked={draft.early_leave_mode === k} disabled={!canEdit} onChange={() => set("early_leave_mode", k)} />
              {EARLY_LEAVE_MODE_LABELS[k]}
            </label>
          ))}
        </div>
      </Section>

      <Section title="الوردية الافتراضية" hint="للموظفين اللي مش مربوطين بوردية — من غيرها مش هيتحسب لهم تأخير">
        <select className={selectCls} value={draft.default_shift_id ?? ""} disabled={!canEdit} onChange={(e) => set("default_shift_id", e.target.value || null)}>
          <option value="">{isNamed ? "نفس الوردية الافتراضية للشركة" : "بدون وردية افتراضية"}</option>
          {(shifts.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)})</option>)}
        </select>
        <p className="mt-2 text-xs text-muted-foreground">{fmt(noShift)} موظف نشط من غير وردية خاصة.</p>
      </Section>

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

      {canEdit && <RecomputeCard policy={policy} dirty={dirty} />}
    </div>
  );
}

function RecomputeCard({ policy, dirty }: { policy: CompanyPolicy; dirty: boolean }) {
  const qc = useQueryClient();
  const current = useMemo(() => payrollCycle(payrollMonthOf(todayCairo(), policy.cycle_start_day), policy.cycle_start_day), [policy.cycle_start_day]);
  const [range, setRange] = useState<DateRange | null>(current);
  const run = useMutation({
    mutationFn: async () => {
      if (!range) throw new Error("اختر الفترة");
      const { data, error } = await supabase.rpc("hr_recompute_lateness", { _from: range.from, _to: range.to });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: (n) => { toast.success(n ? `اتحدّث تأخير ${n} يوم` : "مفيش أيام محتاجة تتغير"); qc.invalidateQueries(); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Section title="إعادة احتساب التأخير لفترة" hint="بعد تغيير السياسة أو الورديات: بيحسب تأخير وانصراف أيام البصمة من جديد. التعديلات اليدوية والفترات المقفولة مش بتتلمس" className="lg:col-span-2">
      <div className="flex flex-wrap items-center gap-3">
        <DateRangePicker value={range} onChange={setRange} align="start" />
        <Button variant="outline" disabled={dirty || !range || run.isPending} onClick={() => run.mutate()}>
          <RefreshCw className={`h-4 w-4 ${run.isPending ? "animate-spin" : ""}`} /> {run.isPending ? "جارٍ الاحتساب…" : "احسب من جديد"}
        </Button>
        {dirty && <span className="text-xs text-destructive">احفظ الإعدادات الأول</span>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">شهران كحد أقصى في المرة الواحدة. البصمات الجديدة بيتحسب تأخيرها تلقائي.</p>
    </Section>
  );
}

function PenaltiesTab({ draft, set, canEdit }: TabProps) {
  const plans = usePayPlans();
  const seq = Array.from({ length: Math.max(4, draft.free_forgotten_punches + 2) }, (_, i) => i + 1);
  const tiers = draft.late_tiers;
  const setTier = (i: number, patch: Partial<(typeof tiers)[number]>) => set("late_tiers", tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const addTier = () => {
    const open = tiers.at(-1)?.up_to === null ? tiers.at(-1)! : null;
    const closed = open ? tiers.slice(0, -1) : tiers;
    const last = closed.at(-1)?.up_to ?? 0;
    set("late_tiers", [...closed, { up_to: last + 30, days: 0.5 }, ...(open ? [open] : [])]);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="طريقة خصم التأخير" hint="بعد السماح (يومي أو شهري) حسب تبويب «الحضور والتأخير»" className="lg:col-span-2">
        <ChoiceCards value={draft.late_deduction_method} disabled={!canEdit} onChange={(v) => set("late_deduction_method", v)}
          options={[
            { value: "minutes", title: "بالدقيقة", hint: "كل دقيقة بقيمة دقيقة من المرتب × معامل خطة الأجور" },
            { value: "tiers", title: "بالشرائح", hint: "كل يوم تأخير بيتخصم جزء من يوم حسب مدته" },
          ]} />
        {draft.late_deduction_method === "tiers" && (
          <div className="mt-4 space-y-2">
            {tiers.map((t, i) => {
              const prev = i === 0 ? 0 : tiers[i - 1]!.up_to ?? 0;
              const last = i === tiers.length - 1;
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-2 text-sm">
                  <span className="text-muted-foreground">تأخير من {fmt(prev + 1)}</span>
                  {t.up_to === null ? <span className="font-medium">فأكثر</span> : (
                    <>
                      <span className="text-muted-foreground">إلى</span>
                      <Input type="number" dir="ltr" className="num h-8 w-20" value={t.up_to} disabled={!canEdit} onChange={(e) => setTier(i, { up_to: Number(e.target.value) })} />
                      <span className="text-muted-foreground">دقيقة</span>
                    </>
                  )}
                  <span className="mx-1">←</span>
                  <Input type="number" dir="ltr" step={0.25} className="num h-8 w-20" value={t.days} disabled={!canEdit} onChange={(e) => setTier(i, { days: Number(e.target.value) })} />
                  <span className="text-muted-foreground">يوم</span>
                  {canEdit && last && (
                    <label className="ms-2 flex items-center gap-1 text-xs text-muted-foreground">
                      <input type="checkbox" checked={t.up_to === null} onChange={(e) => setTier(i, { up_to: e.target.checked ? null : prev + 30 })} /> مفتوحة
                    </label>
                  )}
                  {canEdit && tiers.length > 1 && (
                    <Button variant="ghost" size="icon" className="ms-auto h-8 w-8" aria-label="حذف الشريحة" onClick={() => set("late_tiers", tiers.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  )}
                </div>
              );
            })}
            {canEdit && tiers.length < 6 && <Button variant="outline" size="sm" onClick={addTier}><Plus className="h-4 w-4" /> شريحة</Button>}
          </div>
        )}
      </Section>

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

      <Section title="الغياب ومعامل الخصم (حسب خطة الأجور)" hint="الغياب من غير إذن يُخصم بقيمة اليوم × معامل الغياب، والتأخير × معامل التأخير">
        <MiniTable head={["الخطة", "معامل الغياب", "خصم التأخير"]}
          rows={(plans.data ?? []).map((p) => [p.name, `× ${fmt(Number(p.absence_deduction_multiplier))}`, p.late_deduction_enabled ? `× ${fmt(Number(p.late_deduction_multiplier))}` : "متوقف"])}
          empty="لا توجد خطط أجور — الغياب يُخصم يوم بيوم والتأخير × 1" />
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
  const unlimited = draft.annual_max_days_per_request === 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="رصيد الإجازة الاعتيادية (السنوية)" hint="الرصيد بيتجمع شهريًا ويترحّل، والطلب بيتوزع تلقائي بين مدفوع وغير مدفوع">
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

      <Section title="شروط طلب الإجازة الاعتيادية" hint="مدة الطلب الواحد والإخطار المسبق — تعديلات الموارد بأثر رجعي مش بتتقيد بيها">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="أقل مدة في الطلب" unit="يوم" value={draft.annual_min_days_per_request} def={DEFAULT_POLICY.annual_min_days_per_request} disabled={!canEdit} onChange={(v) => set("annual_min_days_per_request", v)} />
          <div className="space-y-1.5">
            <Label className="text-sm">أقصى مدة في الطلب</Label>
            <div className="flex items-center gap-2">
              <Input type="number" dir="ltr" className="num w-28" disabled={!canEdit || unlimited} value={unlimited ? "" : draft.annual_max_days_per_request}
                onChange={(e) => set("annual_max_days_per_request", e.target.value === "" ? NaN : Number(e.target.value))} />
              <span className="text-sm text-muted-foreground">يوم</span>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={unlimited} disabled={!canEdit} onChange={(e) => set("annual_max_days_per_request", e.target.checked ? 0 : Math.max(1, draft.annual_min_days_per_request))} /> بدون حد
            </label>
          </div>
          <NumberField label="الإخطار المسبق" unit="يوم قبل الإجازة" hint="0 = ممكن يطلب لنفس اليوم" value={draft.annual_notice_days} def={DEFAULT_POLICY.annual_notice_days} disabled={!canEdit} onChange={(v) => set("annual_notice_days", v)} />
        </div>
        <p className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
          الطلب الواحد {!unlimited && draft.annual_min_days_per_request === draft.annual_max_days_per_request
            ? (draft.annual_max_days_per_request === 1 ? <>يوم واحد بس</> : <><b className="num">{fmt(draft.annual_max_days_per_request)}</b> يوم بالظبط</>)
            : <>من <b className="num">{fmt(draft.annual_min_days_per_request)}</b> {unlimited ? "يوم فأكثر" : <>إلى <b className="num">{fmt(draft.annual_max_days_per_request)}</b> يوم</>}</>}
          {draft.annual_notice_days > 0 ? <>، ويتقدم قبلها بـ <b className="num">{fmt(draft.annual_notice_days)}</b> يوم.</> : "، ومن غير إخطار مسبق."}
        </p>
      </Section>

      <Section title="الإجازة العارضة" hint="للظروف المفاجئة — بتتحسب من رصيد سنوي منفصل">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="أقصى أيام متتالية" unit="يوم" value={draft.casual_max_consecutive} def={DEFAULT_POLICY.casual_max_consecutive} disabled={!canEdit} onChange={(v) => set("casual_max_consecutive", v)} />
          <NumberField label="الرصيد في السنة" unit="يوم / سنة" value={draft.casual_max_per_year} def={DEFAULT_POLICY.casual_max_per_year} disabled={!canEdit} onChange={(v) => set("casual_max_per_year", v)} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border p-3">
          <div className="text-sm">{draft.casual_auto_approve ? "تتقبل تلقائي طالما في الحدود" : "تروح للمدير والموارد للموافقة"}</div>
          <Switch checked={draft.casual_auto_approve} disabled={!canEdit} onCheckedChange={(v) => set("casual_auto_approve", v)} />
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
      <Section title="مين بيتحسب بالحضور؟" hint="بيتحدد من ملف الموظف وخطة الأجور" className="lg:col-span-2">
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

type PolicyRow = { id: string; name: string };

function WorkPolicyBar({ editing, onSwitch, canEdit, draft, rows, onCreated, onDeleted }: {
  editing: string; onSwitch: (id: string) => void; canEdit: boolean; draft: CompanyPolicy; rows: PolicyRow[];
  onCreated: (id: string) => void; onDeleted: () => void;
}) {
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const { policyIdFor } = usePolicyFor();
  const qc = useQueryClient();
  const [nameDlg, setNameDlg] = useState<null | "new" | "rename">(null);
  const [name, setName] = useState("");
  const [linksOpen, setLinksOpen] = useState(false);
  const current = rows.find((r) => r.id === editing) ?? null;
  const active = (emps ?? []).filter((e) => e.is_active);
  const countFor = (id: string | null) => active.filter((e) => policyIdFor(e) === id).length;

  const saveName = useMutation({
    mutationFn: async () => {
      const n = name.trim();
      if (n.length < 2) throw new Error("اكتب اسم السياسة (حرفين على الأقل)");
      if (nameDlg === "rename" && current) {
        const { error } = await supabase.from("hr_work_policies").update({ name: n }).eq("id", current.id);
        if (error) throw error;
        return current.id;
      }
      const fields = pickWorkPolicyFields(draft);
      const { data, error } = await supabase.from("hr_work_policies").insert({
        tenant_id: me!.profile!.tenant_id, name: n, ...fields, late_tiers: fields.late_tiers as unknown as Json, default_shift_id: null,
      }).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      const wasNew = nameDlg === "new";
      setNameDlg(null);
      await qc.invalidateQueries({ queryKey: ["hr_work_policies"] });
      if (wasNew) { onCreated(id); toast.success("اتعملت السياسة — عدّل قواعدها واحفظ، وبعدين اربطها"); }
      else toast.success("اتغيّر الاسم");
    },
    onError: (e) => toast.error(e.message.includes("duplicate") ? "في سياسة بنفس الاسم" : e.message),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("hr_work_policies").delete().eq("id", current!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("اتمسحت السياسة ورجع موظفيها للسياسة العامة");
      onDeleted();
      ["hr_work_policies", "hr_departments", "hr_sites", "employees"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card className="mb-4 flex flex-wrap items-center gap-3 border-primary/30 bg-primary/5 p-3">
      <Layers className="h-5 w-5 text-primary" />
      <span className="text-sm font-medium">السياسة اللي بتعدّلها:</span>
      <select className={`${selectCls} min-w-52`} value={editing} onChange={(e) => onSwitch(e.target.value)} aria-label="اختيار سياسة العمل">
        <option value="company">السياسة العامة للشركة ({fmt(countFor(null))} موظف)</option>
        {rows.map((r) => <option key={r.id} value={r.id}>{r.name} ({fmt(countFor(r.id))} موظف)</option>)}
      </select>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { setName(""); setNameDlg("new"); }}><Plus className="h-4 w-4" /> سياسة جديدة</Button>
          {current && (
            <>
              <Button size="sm" onClick={() => setLinksOpen(true)}><Link2 className="h-4 w-4" /> ربط بإدارات وفروع وموظفين</Button>
              <Button size="sm" variant="ghost" aria-label="تغيير الاسم" onClick={() => { setName(current.name); setNameDlg("rename"); }}><Pencil className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" aria-label="حذف السياسة" onClick={() => confirm(`حذف سياسة «${current.name}»؟ موظفيها هيرجعوا للسياسة العامة.`) && remove.mutate()}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </>
          )}
        </div>
      )}
      <p className="w-full text-xs text-muted-foreground">
        {current
          ? "التعديلات في تبويبات الحضور والجزاءات والإجازات بتخص السياسة دي بس. الإدارات والفروع والموظفين اللي مش مربوطين بسياسة بياخدوا السياسة العامة."
          : "دي القواعد العامة لكل الشركة. لو إدارة أو فرع ليهم قواعد مختلفة (زي أيام راحة غير)، اعمل لهم سياسة جديدة واربطها بيهم."}
      </p>

      <Dialog open={!!nameDlg} onOpenChange={(o) => !o && setNameDlg(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader><DialogTitle>{nameDlg === "new" ? "سياسة عمل جديدة" : "تغيير اسم السياسة"}</DialogTitle></DialogHeader>
          <Label className="text-sm">اسم السياسة</Label>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: سياسة الإدارة — جمعة وسبت" />
          {nameDlg === "new" && <p className="text-xs text-muted-foreground">هتبدأ بنسخة من القواعد المعروضة دلوقتي، وبعدها تعدّل اللي يختلف.</p>}
          <Button disabled={saveName.isPending} onClick={() => saveName.mutate()}>{nameDlg === "new" ? "إنشاء" : "حفظ"}</Button>
        </DialogContent>
      </Dialog>
      {linksOpen && current && <PolicyLinksDialog policy={current} onClose={() => setLinksOpen(false)} />}
    </Card>
  );
}
