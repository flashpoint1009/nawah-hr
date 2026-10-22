import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, MapPin, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { distanceMeters, todayCairo, useEmployees, useSites } from "@/hooks/use-hr-data";

export const Route = createFileRoute("/_authenticated/attendance")({
  staticData: { sitemap: false },
  head: () => pageHead("الحضور اليومي | نواة", "نواة — الحضور اليومي لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: AttendancePage,
});

const STATUS: Record<string, string> = { present: "حاضر", late: "متأخر", absent: "غائب", leave: "إجازة", mission: "مأمورية", holiday: "عطلة", off: "راحة" };
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }) : "—");

function AttendancePage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayCairo());
  const [editing, setEditing] = useState<{ userId: string; rowId?: string; status: string } | null>(null);
  const [reason, setReason] = useState("");
  const { data: emps } = useEmployees();
  const { data: sites } = useSites();

  const rows = useQuery({
    queryKey: ["attendance", date],
    queryFn: async () => (await supabase.from("hr_attendance").select("*").eq("date", date)).data ?? [],
  });
  const month = date.slice(0, 7) + "-01";
  const lock = useQuery({
    queryKey: ["lock", month],
    queryFn: async () => (await supabase.from("attendance_month_locks").select("*").eq("month_date", month).maybeSingle()).data,
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      if (reason.trim().length < 3) throw new Error("سبب التعديل إلزامي");
      const res = editing.rowId
        ? await supabase.from("hr_attendance").update({ status: editing.status, edit_reason: reason }).eq("id", editing.rowId)
        : await supabase.from("hr_attendance").insert({ user_id: editing.userId, tenant_id: me!.profile!.tenant_id, date, status: editing.status, source: "manual_override", edit_reason: reason });
      if (res.error) throw res.error;
    },
    onSuccess: () => { toast.success("تم التعديل"); setEditing(null); setReason(""); qc.invalidateQueries({ queryKey: ["attendance", date] }); },
    onError: (e) => toast.error(e.message),
  });

  const lockMonth = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("attendance_month_locks").insert({ tenant_id: me!.profile!.tenant_id, month_date: month, locked_by: me!.user.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lock", month] }),
    onError: (e) => toast.error(e.message),
  });

  const list = (emps ?? []).filter((e) => e.is_active && !e.hr_hidden);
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
        subtitle="الشبكة اليومية — أي تعديل يتطلب سبباً ويُحفظ الأصل في السجل"
        action={
          <div className="flex items-center gap-2">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
            {me?.isHr && (lock.data ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground"><Lock className="h-3 w-3" /> الشهر مقفل</span>
            ) : (
              <Button variant="outline" size="sm" onClick={() => lockMonth.mutate()}><Lock className="h-4 w-4" /> قفل الشهر</Button>
            ))}
          </div>
        }
      />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{["الموظف", "الحالة", "دخول", "خروج", "تأخير", "إضافي", "الموقع", "ملاحظة", ""].map((h) => <th key={h} className="px-3 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {list.map((e) => {
              const r = rows.data?.find((x) => x.user_id === e.id);
              const g = r ? geo(r.check_in_lat, r.check_in_lng, e.site_id) : null;
              return (
                <tr key={e.id} className="hover:bg-muted/40">
                  <td className="px-3 py-2"><div className="font-medium">{e.full_name}</div><div className="text-xs text-muted-foreground" dir="ltr">{e.employee_code}</div></td>
                  <td className="px-3 py-2">{r ? STATUS[r.status] : <span className="text-muted-foreground">لا يوجد تسجيل</span>}</td>
                  <td className="num px-3 py-2">{time(r?.check_in_at ?? null)}</td>
                  <td className="num px-3 py-2">{time(r?.check_out_at ?? null)}</td>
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
                    {me?.isHr && !lock.data && (
                      <Button variant="ghost" size="icon" aria-label="تعديل" onClick={() => setEditing({ userId: e.id, ...(r ? { rowId: r.id } : {}), status: r?.status ?? "present" })}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent dir="rtl">
          <DialogHeader><DialogTitle>تعديل يوم الحضور</DialogTitle></DialogHeader>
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
