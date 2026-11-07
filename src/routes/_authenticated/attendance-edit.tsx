import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarCheck, Lock, Pencil, Plane, TimerOff, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { useMe } from "@/hooks/use-me";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { usePolicyFor } from "@/hooks/use-plan-policy";
import { todayCairo, useEmployees, useNameOf } from "@/hooks/use-hr-data";
import { ActivityAttendancePanel } from "@/components/hr/ActivityAttendancePanel";
import { payrollCycle, payrollMonthOf } from "@/lib/payroll-cycle";
import { WEEKDAY_LABELS } from "@/lib/company-policy";
import type { DateRange } from "@/lib/date-range";
import {
  buildDayPatch, consecutiveRuns, EDIT_STATUS_LABELS, EDIT_STATUSES, formFromRow, LEAVE_TYPE_LABELS, lineTotals, monthLines,
  cairoHHMM, type AttRow, type DayForm, type DayLine, type EditStatus,
} from "@/lib/attendance-edit";

export const Route = createFileRoute("/_authenticated/attendance-edit")({
  staticData: { sitemap: false },
  head: () => pageHead("تعديل الحضور بأثر رجعي | نواة", "تعديل حضور الموظف لأي يوم سابق: تحويل الغياب لإجازة معتمدة أو مأمورية وتخفيض أو إلغاء التأخير مع سبب وسجل."),
  component: AttendanceEditPage,
});

const STATUS_TONE: Record<string, string> = {
  present: "bg-secondary text-success", late: "bg-gold-soft text-accent-foreground", absent: "bg-destructive/10 text-destructive",
  leave: "bg-primary/10 text-primary", mission: "bg-primary/10 text-primary", holiday: "bg-muted text-muted-foreground", off: "bg-muted text-muted-foreground",
};

type BulkKind = "leave" | "mission" | "clearLate";
type AttPatch = Database["public"]["Tables"]["hr_attendance"]["Update"];

function AttendanceEditPage() {
  const { data: me } = useMe();
  const { policy } = useCompanyPolicy();
  const qc = useQueryClient();
  const { data: emps } = useEmployees();
  const nameOfEmp = useNameOf();
  const staff = useMemo(() => (emps ?? []).filter((e) => e.is_active && !e.hr_hidden && e.id !== me?.user.id), [emps, me]);
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState("");
  const emp = staff.find((e) => e.id === userId);
  const { policyFor } = usePolicyFor();
  const weekend = policyFor(emp).weekend_days;
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? staff.filter((e) => e.full_name.toLowerCase().includes(q) || e.employee_code.toLowerCase().includes(q)) : staff).slice(0, 200);
  }, [staff, search]);

  const [picked, setPicked] = useState<DateRange | null>(null);
  const cycle = payrollCycle(payrollMonthOf(todayCairo(), policy.cycle_start_day), policy.cycle_start_day);
  const range = picked ?? cycle;
  const shiftMonth = (delta: number) => {
    const ym = payrollMonthOf(range.to, policy.cycle_start_day);
    const [y, m] = ym.split("-").map(Number) as [number, number];
    setPicked(payrollCycle(new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7), policy.cycle_start_day));
    setSelected(new Set());
  };

  const rows = useQuery({
    enabled: !!userId,
    queryKey: ["attendance-edit", userId, range.from, range.to],
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_attendance").select("id,date,status,check_in_at,check_out_at,late_minutes,early_leave_minutes,overtime_minutes,edit_reason,original_status")
        .eq("user_id", userId).gte("date", range.from).lte("date", range.to).order("date");
      if (error) throw error;
      return (data ?? []) as AttRow[];
    },
  });
  const locks = useQuery({
    queryKey: ["attendance-edit-locks", range.from, range.to],
    queryFn: async () => {
      const [m, r] = await Promise.all([
        supabase.from("attendance_month_locks").select("month_date").gte("month_date", range.from.slice(0, 7) + "-01").lte("month_date", range.to.slice(0, 7) + "-01"),
        supabase.from("payroll_runs").select("period_start,period_end,status").neq("status", "draft").lte("period_start", range.to).gte("period_end", range.from),
      ]);
      return { months: new Set((m.data ?? []).map((x) => x.month_date.slice(0, 7))), runs: r.data ?? [] };
    },
  });
  const isLocked = (d: string) => !!locks.data && (locks.data.months.has(d.slice(0, 7)) || locks.data.runs.some((r) => d >= r.period_start && d <= r.period_end));

  const lines = useMemo(() => monthLines(range, rows.data ?? []), [range, rows.data]);
  const totals = lineTotals(lines, weekend);
  const today = todayCairo();

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggle = (d: string) => setSelected((s) => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  const selectable = lines.filter((l) => !isLocked(l.date) && l.date <= today);

  const [editing, setEditing] = useState<DayLine | null>(null);
  const [form, setForm] = useState<DayForm>(formFromRow(null));
  const [leaveType, setLeaveType] = useState("annual");
  const openEdit = (l: DayLine, preset?: Partial<DayForm>) => { setEditing(l); setForm({ ...formFromRow(l.row), ...preset }); setLeaveType("annual"); };
  const [bulk, setBulk] = useState<BulkKind | null>(null);
  const [bulkReason, setBulkReason] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["attendance-edit"] });
    qc.invalidateQueries({ queryKey: ["attendance"] });
  };

  const upsertDay = async (date: string, row: AttRow | null, patch: AttPatch) => {
    const pick = <T,>(v: T | undefined, fallback: T) => (v === undefined ? fallback : v);
    const { error } = await supabase.rpc("hr_retro_attendance_upsert", {
      _user: userId, _date: date,
      _status: pick(patch.status, row?.status ?? "present"),
      _check_in: pick(patch.check_in_at, row?.check_in_at ?? null) as string,
      _check_out: pick(patch.check_out_at, row?.check_out_at ?? null) as string,
      _late: pick(patch.late_minutes, row?.late_minutes ?? 0),
      _early: pick(patch.early_leave_minutes, row?.early_leave_minutes ?? 0),
      _overtime: pick(patch.overtime_minutes, row?.overtime_minutes ?? 0),
      _reason: patch.edit_reason ?? "",
    });
    if (error) throw new Error(error.message);
  };
  const retroLeave = async (from: string, to: string, type: string, reason: string) => {
    const { error } = await supabase.rpc("hr_retro_leave", { _user: userId, _from: from, _to: to, _type: type, _reason: reason });
    if (error) throw error;
  };

  const saveDay = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      if (form.status === "leave") {
        if (form.reason.trim().length < 3) throw new Error("سبب التعديل إلزامي (3 أحرف على الأقل)");
        return retroLeave(editing.date, editing.date, leaveType, form.reason.trim());
      }
      const { patch, errors } = buildDayPatch(editing.date, form);
      if (!patch) throw new Error(errors[0]);
      await upsertDay(editing.date, editing.row, patch);
    },
    onSuccess: () => { toast.success("تم حفظ التعديل"); setEditing(null); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  const runBulk = useMutation({
    mutationFn: async () => {
      const reason = bulkReason.trim();
      if (reason.length < 3) throw new Error("سبب التعديل إلزامي (3 أحرف على الأقل)");
      const days = lines.filter((l) => selected.has(l.date));
      let done = 0;
      if (bulk === "leave") {
        for (const r of consecutiveRuns(days.map((d) => d.date))) { await retroLeave(r.from, r.to, leaveType, reason); done += 1; }
        return `تم إنشاء ${done} إجازة معتمدة`;
      }
      for (const l of days) {
        if (bulk === "clearLate") {
          if (!l.row || (l.row.late_minutes === 0 && (l.row.early_leave_minutes ?? 0) === 0)) continue;
          await upsertDay(l.date, l.row, { late_minutes: 0, early_leave_minutes: 0, status: l.row.status === "late" ? "present" : l.row.status, edit_reason: reason });
        } else {
          await upsertDay(l.date, l.row, { status: "mission", late_minutes: 0, early_leave_minutes: 0, edit_reason: reason });
        }
        done++;
      }
      return `تم تعديل ${done} يوم`;
    },
    onSuccess: (msg) => { toast.success(msg); setBulk(null); setBulkReason(""); setSelected(new Set()); refresh(); },
    onError: (e) => { toast.error(e.message); refresh(); },
  });

  return (
    <>
      <PageHeader
        title="تعديل الحضور بأثر رجعي"
        subtitle="اختار الموظف والشهر، وعدّل أي يوم: غياب لإجازة معتمدة أو مأمورية، تخفيض أو إلغاء التأخير. كل تعديل بسبب ويتسجل الأصل."
      />
      {me?.isHr && !me.isMaster && <ActivityAttendancePanel nameOf={nameOfEmp} />}

      <Card className="mb-4 grid gap-3 p-4 md:grid-cols-[1fr_1fr_auto]">
        <div className="space-y-1.5">
          <Label>الموظف</Label>
          <Input placeholder="ابحث بالاسم أو الكود…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>&nbsp;</Label>
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={userId} onChange={(e) => { setUserId(e.target.value); setSelected(new Set()); }} aria-label="اختر الموظف">
            <option value="">— اختر الموظف ({matches.length}) —</option>
            {matches.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.full_name}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>الفترة</Label>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={() => shiftMonth(-1)} aria-label="الشهر السابق">→</Button>
            <DateRangePicker value={range} onChange={(r) => { setPicked(r); setSelected(new Set()); }} />
            <Button variant="outline" size="sm" onClick={() => shiftMonth(1)} aria-label="الشهر التالي">←</Button>
          </div>
        </div>
      </Card>

      {!emp ? (
        <Card className="p-10 text-center text-muted-foreground">اختار موظف علشان تظهر أيام الشهر</Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {([
              ["حضور", totals.present], ["تأخير", totals.late], ["غياب", totals.absent], ["إجازات", totals.leave],
              ["مأمورية", totals.mission], ["بدون تسجيل", totals.unrecorded], ["دقائق تأخير", totals.lateMinutes], ["انصراف مبكر", totals.earlyMinutes],
            ] as const).map(([l, v]) => (
              <Card key={l} className="p-3"><div className="text-xs text-muted-foreground">{l}</div><div className="num text-xl font-bold">{v}</div></Card>
            ))}
          </div>

          {selected.size > 0 && (
            <Card className="mb-3 flex flex-wrap items-center gap-2 border-primary/40 bg-primary/5 p-3">
              <span className="text-sm font-medium">محدد {selected.size} يوم</span>
              <Button size="sm" onClick={() => { setBulk("leave"); setLeaveType("annual"); }}><CalendarCheck className="h-4 w-4" /> تحويل لإجازة معتمدة</Button>
              <Button size="sm" variant="outline" onClick={() => setBulk("mission")}><Plane className="h-4 w-4" /> تحويل لمأمورية</Button>
              <Button size="sm" variant="outline" onClick={() => setBulk("clearLate")}><TimerOff className="h-4 w-4" /> إلغاء التأخير والانصراف المبكر</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}><X className="h-4 w-4" /> إلغاء التحديد</Button>
            </Card>
          )}

          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">
                    <Checkbox aria-label="تحديد الكل" checked={selectable.length > 0 && selectable.every((l) => selected.has(l.date))}
                      onCheckedChange={(v) => setSelected(v ? new Set(selectable.map((l) => l.date)) : new Set())} />
                  </th>
                  {["التاريخ", "اليوم", "الحالة", "دخول", "خروج", "تأخير", "انصراف مبكر", "إضافي", "التعديل", ""].map((h) => <th key={h} className="px-3 py-3 text-start font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {lines.map((l) => {
                  const r = l.row;
                  const locked = isLocked(l.date);
                  const future = l.date > today;
                  const rest = !r && weekend.includes(l.weekday);
                  return (
                    <tr key={l.date} className={`${selected.has(l.date) ? "bg-primary/5" : "hover:bg-muted/40"} ${rest ? "text-muted-foreground" : ""}`}>
                      <td className="px-3 py-2">{!locked && !future && <Checkbox aria-label={`تحديد ${l.date}`} checked={selected.has(l.date)} onCheckedChange={() => toggle(l.date)} />}</td>
                      <td className="num whitespace-nowrap px-3 py-2" dir="ltr">{l.date}</td>
                      <td className="px-3 py-2">{WEEKDAY_LABELS[l.weekday]}</td>
                      <td className="px-3 py-2">
                        {r ? <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONE[r.status] ?? ""}`}>{EDIT_STATUS_LABELS[r.status as EditStatus] ?? r.status}</span>
                          : rest ? <span className="text-xs">راحة أسبوعية</span>
                          : future ? <span className="text-xs text-muted-foreground">—</span>
                          : <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">بدون تسجيل</span>}
                      </td>
                      <td className="num px-3 py-2" dir="ltr">{cairoHHMM(r?.check_in_at ?? null) || "—"}</td>
                      <td className="num px-3 py-2" dir="ltr">{cairoHHMM(r?.check_out_at ?? null) || "—"}</td>
                      <td className={`num px-3 py-2 ${r?.late_minutes ? "font-semibold text-destructive" : ""}`}>{r?.late_minutes || "—"}</td>
                      <td className={`num px-3 py-2 ${r?.early_leave_minutes ? "font-semibold text-destructive" : ""}`}>{r?.early_leave_minutes || "—"}</td>
                      <td className="num px-3 py-2">{r?.overtime_minutes || "—"}</td>
                      <td className="max-w-48 truncate px-3 py-2 text-xs text-muted-foreground" title={r?.edit_reason ?? ""}>
                        {r?.edit_reason ? `${r.original_status ? (EDIT_STATUS_LABELS[r.original_status as EditStatus] ?? r.original_status) + " ← " : ""}${r.edit_reason}` : ""}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {locked ? <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3 w-3" /> مقفل</span>
                          : future ? null : (
                          <div className="flex gap-1">
                            {(r?.late_minutes ?? 0) > 0 && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openEdit(l, { lateMinutes: 0 })}>إلغاء التأخير</Button>}
                            {(!r || r.status === "absent") && !rest && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openEdit(l, { status: "leave" })}>إجازة</Button>}
                            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => openEdit(l)} aria-label={`تعديل ${l.date}`}><Pencil className="h-3.5 w-3.5" /></Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader><DialogTitle>تعديل يوم <span className="num" dir="ltr">{editing?.date}</span> — {emp?.full_name}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>الحالة</Label>
              <div className="flex flex-wrap gap-1.5">
                {EDIT_STATUSES.map((s) => (
                  <button key={s} type="button" onClick={() => setForm((f) => ({ ...f, status: s }))} aria-pressed={form.status === s}
                    className={`rounded-full border px-3 py-1 text-sm ${form.status === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                    {s === "leave" ? "إجازة معتمدة" : EDIT_STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
            {form.status === "leave" ? (
              <div className="space-y-1.5">
                <Label>نوع الإجازة</Label>
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                  {Object.entries(LEAVE_TYPE_LABELS).filter(([k]) => k !== "mission").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <p className="text-xs text-muted-foreground">هيتعمل طلب إجازة معتمد باسمك، وتتطبق عليه قواعد الرصيد في إعدادات الشركة.</p>
              </div>
            ) : (form.status === "present" || form.status === "late") ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>الدخول</Label><Input type="time" dir="ltr" value={form.checkIn} onChange={(e) => setForm((f) => ({ ...f, checkIn: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label>الخروج</Label><Input type="time" dir="ltr" value={form.checkOut} onChange={(e) => setForm((f) => ({ ...f, checkOut: e.target.value }))} /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <MinutesField label="تأخير (دقيقة)" value={form.lateMinutes} onChange={(v) => setForm((f) => ({ ...f, lateMinutes: v }))} />
                  <MinutesField label="انصراف مبكر" value={form.earlyMinutes} onChange={(v) => setForm((f) => ({ ...f, earlyMinutes: v }))} />
                  <MinutesField label="إضافي" value={form.overtimeMinutes} onChange={(v) => setForm((f) => ({ ...f, overtimeMinutes: v }))} />
                </div>
                {editing?.row && editing.row.late_minutes !== form.lateMinutes && (
                  <p className="text-xs text-muted-foreground">التأخير من <b className="num">{editing.row.late_minutes}</b> إلى <b className="num">{Number.isFinite(form.lateMinutes) ? form.lateMinutes : "—"}</b> دقيقة</p>
                )}
              </>
            ) : form.status === "mission" ? (
              <MinutesField label="إضافي (دقيقة)" value={form.overtimeMinutes} onChange={(v) => setForm((f) => ({ ...f, overtimeMinutes: v }))} />
            ) : null}
            <div className="space-y-1.5">
              <Label>سبب التعديل *</Label>
              <Input placeholder="مثال: إذن من المدير المباشر / مأمورية لدى عميل" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>إلغاء</Button>
              <Button disabled={saveDay.isPending} onClick={() => saveDay.mutate()}>{saveDay.isPending ? "جارٍ الحفظ…" : "حفظ"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!bulk} onOpenChange={(o) => !o && setBulk(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bulk === "leave" ? "تحويل لإجازة معتمدة" : bulk === "mission" ? "تحويل لمأمورية" : "إلغاء التأخير والانصراف المبكر"} — {selected.size} يوم</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {bulk === "leave" && (
              <div className="space-y-1.5">
                <Label>نوع الإجازة</Label>
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                  {Object.entries(LEAVE_TYPE_LABELS).filter(([k]) => k !== "mission").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <p className="text-xs text-muted-foreground">الأيام المتتالية بتبقى طلب واحد. قواعد الرصيد والحد الشهري بتتطبق.</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>سبب التعديل *</Label>
              <Input value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="السبب يتسجل على كل يوم" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setBulk(null)}>إلغاء</Button>
              <Button disabled={runBulk.isPending} onClick={() => runBulk.mutate()}>{runBulk.isPending ? "جارٍ التنفيذ…" : "تنفيذ"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MinutesField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <div className="flex gap-1">
        <Input type="number" min={0} dir="ltr" className="num" value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} />
        {value > 0 && <Button type="button" size="sm" variant="ghost" className="px-2 text-xs" onClick={() => onChange(0)}>صفر</Button>}
      </div>
    </div>
  );
}
