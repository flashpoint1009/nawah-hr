import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, MapPin, Pencil, List, Clock3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { filterSelectCls, ReportFiltersBar, useReportFilters } from "@/components/hr/ReportFilters";
import { filterEmployees } from "@/lib/report-filters";
import { isSingleDay, type DateRange } from "@/lib/date-range";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { distanceMeters, todayCairo, useEmployees, useSites } from "@/hooks/use-hr-data";
import { AttendancePhoto } from "@/components/hr/AttendancePhoto";
import { TeamDeviceStatus } from "@/components/hr/TeamDeviceStatus";

export const Route = createFileRoute("/_authenticated/attendance")({
  staticData: { sitemap: false },
  head: () => pageHead("الحضور اليومي | نواة", "نواة — الحضور اليومي لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: AttendancePage,
});

const STATUS: Record<string, string> = { present: "حاضر", late: "متأخر", absent: "غائب", leave: "إجازة", mission: "مأمورية", holiday: "عطلة", off: "راحة" };
const STATUS_TONES: Record<string, string> = { present: "bg-success/10 text-success", late: "bg-gold-soft text-accent-foreground", absent: "bg-destructive/10 text-destructive", leave: "bg-secondary text-primary", mission: "bg-secondary text-primary", holiday: "bg-muted text-muted-foreground", off: "bg-muted text-muted-foreground" };
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }) : "—");

function AttendancePage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [range, setRange] = useState<DateRange>(() => ({ from: todayCairo(), to: todayCairo() }));
  const single = isSingleDay(range);
  const date = range.from;
  const [editing, setEditing] = useState<{ userId: string; date: string; rowId?: string; status: string } | null>(null);
  const [reason, setReason] = useState("");
  const { filters, setFilters } = useReportFilters();
  const [statusFilter, setStatusFilter] = useState("");
  const [view, setView] = useState<"list" | "timeline">("list");
  const { data: emps } = useEmployees();
  const { data: sites } = useSites();

  const rows = useQuery({
    queryKey: ["attendance", range.from, range.to],
    queryFn: async () => {
      type Row = Awaited<ReturnType<typeof fetchPage>>[number];
      const fetchPage = async (from: number) => {
        const { data, error } = await supabase.from("hr_attendance").select("*").gte("date", range.from).lte("date", range.to).order("date").order("id").range(from, from + 999);
        if (error) throw error;
        return data ?? [];
      };
      const out: Row[] = [];
      for (let from = 0; ; from += 1000) {
        const page = await fetchPage(from);
        out.push(...page);
        if (page.length < 1000) break;
      }
      return out;
    },
  });
  const month = date.slice(0, 7) + "-01";
  const locks = useQuery({
    queryKey: ["locks", range.from.slice(0, 7), range.to.slice(0, 7)],
    queryFn: async () => (await supabase.from("attendance_month_locks").select("month_date").gte("month_date", range.from.slice(0, 7) + "-01").lte("month_date", range.to.slice(0, 7) + "-01")).data ?? [],
  });
  const lockedMonths = new Set((locks.data ?? []).map((l) => l.month_date.slice(0, 7)));
  const lock = { data: lockedMonths.has(month.slice(0, 7)) };

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      if (reason.trim().length < 3) throw new Error("سبب التعديل إلزامي");
      const res = editing.rowId
        ? await supabase.from("hr_attendance").update({ status: editing.status, edit_reason: reason }).eq("id", editing.rowId)
        : await supabase.from("hr_attendance").insert({ user_id: editing.userId, tenant_id: me!.profile!.tenant_id, date: editing.date, status: editing.status, source: "manual_override", edit_reason: reason });
      if (res.error) throw res.error;
    },
    onSuccess: () => { toast.success("تم التعديل"); setEditing(null); setReason(""); qc.invalidateQueries({ queryKey: ["attendance"] }); },
    onError: (e) => toast.error(e.message),
  });

  const lockMonth = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("attendance_month_locks").insert({ tenant_id: me!.profile!.tenant_id, month_date: month, locked_by: me!.user.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["locks"] }),
    onError: (e) => toast.error(e.message),
  });

  const activeEmps = (emps ?? []).filter((e) => e.is_active && !e.hr_hidden);
  const list = filterEmployees(activeEmps, filters);
  const byId = new Map(list.map((e) => [e.id, e]));
  const lines = single
    ? list.map((e) => ({ e, day: date, r: rows.data?.find((x) => x.user_id === e.id && x.date === date) }))
    : (rows.data ?? []).flatMap((r) => { const e = byId.get(r.user_id); return e ? [{ e, day: r.date, r }] : []; });
  const shown = lines.filter((l) => !statusFilter || (statusFilter === "none" ? !l.r : l.r?.status === statusFilter));
  const geo = (lat: number | null, lng: number | null, siteId: string | null) => {
    if (lat == null || lng == null) return null;
    const s = sites?.find((x) => x.id === siteId);
    if (!s || s.latitude == null || s.longitude == null) return { inside: null as boolean | null, d: 0 };
    const d = distanceMeters([lat, lng], [s.latitude, s.longitude]);
    return { inside: d <= s.radius_meters, d: Math.round(d) };
  };

  return (
    <>
      <PageHeader
        title="الحضور والانصراف"
        subtitle={single ? "الشبكة اليومية — أي تعديل يتطلب سبباً ويُحفظ الأصل في السجل" : "كل تسجيلات الفترة — أي تعديل يتطلب سبباً ويُحفظ الأصل في السجل"}
        action={
          <div className="flex items-center gap-2">
            <DateRangePicker value={range} onChange={setRange} />
            {me?.isHr && single && (lock.data ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground"><Lock className="h-3 w-3" /> الشهر مقفل</span>
            ) : (
              <Button variant="outline" size="sm" onClick={() => lockMonth.mutate()}><Lock className="h-4 w-4" /> قفل الشهر</Button>
            ))}
          </div>
        }
      />
      {me?.isHr && (emps?.length ?? 0) > 0 && (
        <details className="mb-4">
          <summary className="cursor-pointer text-sm font-medium text-primary">حالة موبايلات الموظفين الآن</summary>
          <div className="mt-2"><TeamDeviceStatus title="حالة موبايلات الموظفين" ids={(emps ?? []).slice(0, 300).map(e => e.id)} nameOf={(id) => emps?.find(e => e.id === id)?.full_name ?? "—"} /></div>
        </details>
      )}
      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        extraCount={statusFilter ? 1 : 0}
        onReset={() => setStatusFilter("")}
        resultCount={shown.length}
        extra={
          <select className={filterSelectCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="الحالة">
            <option value="">كل الحالات</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            {single && <option value="none">لا يوجد تسجيل</option>}
          </select>
        }
      />
      <section aria-label="ملخص حالات الحضور" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {[...Object.entries(STATUS), ...(single ? [["none", "بلا تسجيل"]] : [])].map(([key, label]) => <Button key={key} variant="outline" aria-pressed={statusFilter === key} onClick={() => setStatusFilter(statusFilter === key ? "" : key ?? "")} className={`h-auto min-h-20 min-w-0 flex-col items-start gap-2 rounded-lg p-3 text-start ${statusFilter === key ? "border-primary ring-1 ring-primary" : ""} ${STATUS_TONES[key ?? ""] ?? "bg-muted text-muted-foreground"}`}><span className="text-xs">{label}</span><span className="num text-xl font-semibold">{rows.isPending || !emps ? "—" : lines.filter(l => key === "none" ? !l.r : l.r?.status === key).length.toLocaleString("ar-EG")}</span></Button>)}
      </section>
      <div className="mb-4 flex flex-wrap items-center gap-2"><div role="group" aria-label="طريقة عرض الحضور" className="flex gap-1"><Button size="sm" variant={view === "list" ? "default" : "outline"} aria-pressed={view === "list"} onClick={() => setView("list")}><List className="h-4 w-4" />السجل</Button><Button size="sm" variant={view === "timeline" ? "default" : "outline"} aria-pressed={view === "timeline"} onClick={() => setView("timeline")}><Clock3 className="h-4 w-4" />الخط الزمني</Button></div><span className="ms-auto text-xs text-muted-foreground">{shown.length.toLocaleString("ar-EG")} {single ? "موظف" : "تسجيل"}</span></div>
      {rows.isError && <p role="alert" className="mb-4 text-sm text-destructive">تعذر تحميل الحضور. <Button variant="link" onClick={() => rows.refetch()}>إعادة المحاولة</Button></p>}
      {view === "timeline" ? <section aria-label="الخط الزمني للحضور" className="divide-y border-y bg-card px-4">{shown.map(({ e, r, day }) => <article key={`${e.id}|${day}`} className="grid gap-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><div className="min-w-0"><h2 className="text-sm font-semibold">{e.full_name}</h2><div className="mt-2 flex flex-wrap items-center gap-2"><span className={`rounded px-2 py-1 text-xs ${STATUS_TONES[r?.status ?? ""] ?? "bg-muted text-muted-foreground"}`}>{r ? STATUS[r.status] : "بلا تسجيل"}</span><time dir="ltr" className="num text-xs text-muted-foreground">{day}</time></div></div><ol className="grid grid-cols-2 gap-4 border-s-2 border-primary/30 ps-4 text-sm"><li><span className="text-xs text-muted-foreground">الدخول</span><p className="num mt-1 font-semibold">{time(r?.check_in_at ?? null)}</p></li><li><span className="text-xs text-muted-foreground">الخروج</span><p className="num mt-1 font-semibold">{time(r?.check_out_at ?? null)}</p></li>{!!r?.late_minutes && <li className="col-span-2 text-xs text-accent-foreground">تأخير {r.late_minutes} دقيقة</li>}</ol></article>)}{!shown.length && <p className="py-10 text-center text-sm text-muted-foreground">{rows.isPending ? "جارٍ تحميل الحضور…" : "لا توجد تسجيلات في هذه الفترة."}</p>}</section> : <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{[...(single ? [] : ["التاريخ"]), "الموظف", "الحالة", "دخول", "خروج", "تأخير", "إضافي", "الموقع", "ملاحظة", ""].map((h) => <th key={h} className="px-3 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {shown.map(({ e, r, day }) => {
              const g = r ? geo(r.check_in_lat, r.check_in_lng, e.site_id) : null;
              const locked = lockedMonths.has(day.slice(0, 7));
              return (
                <tr key={`${e.id}|${day}`} className="hover:bg-muted/40">
                  {!single && <td className="num whitespace-nowrap px-3 py-2" dir="ltr">{day}</td>}
                  <td className="px-3 py-2"><div className="font-medium">{e.full_name}</div><div className="text-xs text-muted-foreground" dir="ltr">{e.employee_code}</div></td>
                  <td className="px-3 py-2">{r ? <span className={`whitespace-nowrap rounded px-2 py-1 text-xs ${STATUS_TONES[r.status] ?? "bg-muted text-muted-foreground"}`}>{STATUS[r.status]}</span> : <span className="text-muted-foreground">لا يوجد تسجيل</span>}</td>
                  <td className="num px-3 py-2">{time(r?.check_in_at ?? null)}{r?.check_in_selfie && <AttendancePhoto path={r.check_in_selfie} label={`سيلفي حضور ${e.full_name}`} />}</td>
                  <td className="num px-3 py-2">{time(r?.check_out_at ?? null)}{r?.check_out_selfie && <AttendancePhoto path={r.check_out_selfie} label={`سيلفي انصراف ${e.full_name}`} />}</td>
                  <td className="num px-3 py-2">{r?.late_minutes ? `${r.late_minutes} د` : "—"}</td>
                  <td className="num px-3 py-2">{r?.overtime_minutes ? `${r.overtime_minutes} د` : "—"}</td>
                  <td className="px-3 py-2">
                    {g == null ? "—" : (
                      <span className={`inline-flex items-center gap-1 text-xs ${g.inside === false ? "text-destructive" : "text-success"}`}>
                        <MapPin className="h-3 w-3" />{g.inside == null ? "GPS" : g.inside ? "داخل النطاق" : `خارج النطاق (${g.d}م)`}
                      </span>
                    )}
                  </td>
                  <td className="max-w-40 truncate px-3 py-2 text-xs text-muted-foreground">{r?.edit_reason ? `${r.original_status ? STATUS[r.original_status] + " ← " : ""}${r.edit_reason}` : ""}</td>
                  <td className="px-2">
                    {me?.isHr && !locked && (
                      <Button variant="ghost" size="icon" aria-label="تعديل" onClick={() => setEditing({ userId: e.id, date: day, ...(r ? { rowId: r.id } : {}), status: r?.status ?? "present" })}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">لا توجد تسجيلات في هذه الفترة.</td></tr>}
          </tbody>
        </table>
      </Card>}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent dir="rtl">
          <DialogHeader><DialogTitle>تعديل يوم الحضور {editing ? <span className="num text-sm text-muted-foreground" dir="ltr">{editing.date}</span> : null}</DialogTitle></DialogHeader>
          {editing && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <div className="space-y-1.5">
                <Label>الحالة</Label>
                <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                  {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>سبب التعديل (إلزامي)</Label>
                <Input required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={save.isPending}>حفظ</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
