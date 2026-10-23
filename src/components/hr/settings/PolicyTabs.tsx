import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { todayCairo, useEmployees, usePayPlans, useShifts } from "@/hooks/use-hr-data";
import {
  DEFAULT_POLICY, EARLY_LEAVE_MODE_LABELS, LATE_GRACE_MODE_LABELS, WEEKDAY_LABELS,
  type CompanyPolicy, type EarlyLeaveMode, type LateGraceMode,
} from "@/lib/company-policy";
import { chargeableLateness, dayLateness } from "@/lib/lateness-policy";
import { payrollCycle, payrollMonthOf } from "@/lib/payroll-cycle";
import type { DateRange } from "@/lib/date-range";

/** Rule sections (attendance & lateness, penalties, leave) shared by the company settings and pay plans. */

const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

export type TabProps = {
  draft: CompanyPolicy;
  set: <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => void;
  canEdit: boolean;
  hasPlans: boolean;
  /** plan = rules inside a pay plan (company-only parts hidden). */
  scope?: "company" | "plan";
};

export function Section({ title, hint, children, className = "" }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={`p-5 ${className}`}>
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export function NumberField({ label, hint, value, onChange, step = 1, unit, disabled, def }: {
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

export function ChoiceCards<T extends string>({ value, options, onChange, disabled }: {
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

export const selectCls = "h-9 rounded-md border bg-background px-3 text-sm disabled:opacity-60";

export function AttendanceTab({ draft, set, canEdit, policy, dirty, scope = "company" }: TabProps & { policy?: CompanyPolicy; dirty?: boolean }) {
  const isNamed = scope === "plan";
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
        {!isNamed && <p className="mt-2 text-xs text-muted-foreground">{fmt(noShift)} موظف نشط من غير وردية خاصة.</p>}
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

      {!isNamed && <GpsAttendanceCard canEdit={canEdit} />}
      {canEdit && !isNamed && policy && <RecomputeCard policy={policy} dirty={!!dirty} />}
    </div>
  );
}

/** Company-only: let employees record attendance from the phone portal with GPS, geofenced to active sites. */
export function GpsAttendanceCard({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const tenantId = me?.profile?.tenant_id;
  const enabled = useQuery({
    queryKey: ["gps_attendance", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data } = await supabase.from("payroll_settings").select("gps_attendance_enabled").eq("tenant_id", tenantId!).maybeSingle();
      return data?.gps_attendance_enabled === true;
    },
  });
  const save = useMutation({
    mutationFn: async (v: boolean) => {
      if (!tenantId) throw new Error("لا توجد شركة مرتبطة بحسابك");
      const { error } = await supabase.from("payroll_settings").upsert({ tenant_id: tenantId, gps_attendance_enabled: v }, { onConflict: "tenant_id" });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v ? "اتفعّل تسجيل الحضور بالموقع" : "اتقفل تسجيل الحضور بالموقع");
      qc.invalidateQueries({ queryKey: ["gps_attendance"] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Section title="تسجيل الحضور بالموبايل (GPS)" hint="الموظف يبصم من بوابة الهاتف — البصمة تتقبل بس لو جوه نطاق موقع نشط له إحداثيات (من تبويب الورديات والمواقع)">
      <div className="flex items-center justify-between gap-4">
        <div className="text-sm">{enabled.data ? "مفعّل — الموظفون يقدروا يبصموا من موبايلاتهم داخل نطاق المواقع" : "مقفول — الحضور من أجهزة البصمة والاستيراد فقط"}</div>
        <Switch checked={enabled.data === true} disabled={!canEdit || save.isPending} onCheckedChange={(v) => save.mutate(v)} />
      </div>
    </Section>
  );
}

export function RecomputeCard({ policy, dirty }: { policy: CompanyPolicy; dirty: boolean }) {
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

export function PenaltiesTab({ draft, set, canEdit, scope = "company" }: TabProps) {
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

      {scope === "company" && <Section title="الغياب ومعامل الخصم (حسب خطة الأجور)" hint="الغياب من غير إذن يُخصم بقيمة اليوم × معامل الغياب، والتأخير × معامل التأخير">
        <MiniTable head={["الخطة", "معامل الغياب", "خصم التأخير"]}
          rows={(plans.data ?? []).map((p) => [p.name, `× ${fmt(Number(p.absence_deduction_multiplier))}`, p.late_deduction_enabled ? `× ${fmt(Number(p.late_deduction_multiplier))}` : "متوقف"])}
          empty="لا توجد خطط أجور — الغياب يُخصم يوم بيوم والتأخير × 1" />
      </Section>}
    </div>
  );
}

export function LeaveTab({ draft, set, canEdit }: TabProps) {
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

export function MiniTable({ head, rows, empty }: { head: string[]; rows: string[][]; empty: string }) {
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
