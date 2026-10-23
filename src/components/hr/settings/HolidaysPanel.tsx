import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";
import { mergeHolidayCalendar, pendingHolidays, type CalendarRow } from "@/lib/official-holidays";
import { useMe } from "@/hooks/use-me";

export function HolidaysPanel() {
  const { data: me } = useMe();
  const canEdit = !!me?.isHr;
  const qc = useQueryClient();
  const [year, setYear] = useState(new Date().getFullYear());
  const [add, setAdd] = useState({ date: "", name: "" });

  const approved = useQuery({
    queryKey: ["official_holidays", year],
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_official_holidays").select("id,holiday_date,official_date,name")
        .gte("holiday_date", `${year}-01-01`).lte("holiday_date", `${year}-12-31`).order("holiday_date");
      if (error) throw error;
      return data;
    },
  });
  const rows = useMemo(() => mergeHolidayCalendar(egyptHolidaysFor(year), approved.data ?? []), [year, approved.data]);
  const pending = pendingHolidays(rows);
  const refresh = () => qc.invalidateQueries({ queryKey: ["official_holidays"] });

  const approve = useMutation({
    mutationFn: async (list: { holiday_date: string; official_date: string | null; name: string }[]) => {
      if (!list.length) return 0;
      const { error } = await supabase.from("hr_official_holidays").insert(list.map((h) => ({ ...h, tenant_id: me!.profile!.tenant_id })));
      if (error) throw error;
      return list.length;
    },
    onSuccess: (n) => { if (n) toast.success(`تم اعتماد ${n} عطلة — لن تُخصم من الراتب`); setAdd({ date: "", name: "" }); refresh(); },
    onError: (e) => toast.error(e.message.includes("duplicate") ? "هذا اليوم معتمد بالفعل كعطلة" : e.message),
  });
  const move = useMutation({
    mutationFn: async ({ id, holiday_date }: { id: string; holiday_date: string }) => {
      const { error } = await supabase.from("hr_official_holidays").update({ holiday_date }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم تعديل يوم العطلة"); refresh(); },
    onError: (e) => toast.error(e.message.includes("duplicate") ? "هذا اليوم معتمد بالفعل كعطلة" : e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("hr_official_holidays").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم إلغاء اعتماد العطلة"); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  const approveOne = (r: CalendarRow) => approve.mutate([{ holiday_date: r.date, official_date: r.official, name: r.name }]);

  return (
    <>
      <PageHeader
        title="العطلات الرسمية المعتمدة"
        subtitle="العطلة المعتمدة يوم مدفوع دائمًا: لا تُحسب غيابًا ولا يومًا بدون تسجيل، ولا يُحتسب فيها تأخير أو جزاء."
        action={<div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => setYear(year - 1)}>→</Button><span className="num font-semibold">{year}</span><Button variant="outline" size="sm" onClick={() => setYear(year + 1)}>←</Button></div>}
      />
      {canEdit && pending.length > 0 && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 border-accent/40 bg-accent/5 p-3 text-sm">
          <span><span className="num font-semibold">{pending.length}</span> عطلة مقترحة لسنة <span className="num">{year}</span> لم تُعتمد بعد — لن تُحتسب مدفوعة في الرواتب قبل اعتمادها.</span>
          <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(pending)}><CheckCircle2 className="h-4 w-4" /> اعتماد الكل</Button>
        </Card>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground"><tr>{["العطلة", "التاريخ الرسمي", "يوم الإجازة الفعلي", "الحالة", ""].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.date + r.name}>
                <td className="px-4 py-2">{r.name}</td>
                <td className="num px-4 py-2" dir="ltr">{r.official ?? "—"}</td>
                <td className="px-4 py-2">
                  {r.approvedId && canEdit ? (
                    <Input type="date" dir="ltr" className="h-8 w-40" defaultValue={r.date} key={r.date}
                      onBlur={(e) => { const v = e.target.value; if (v && v !== r.date) move.mutate({ id: r.approvedId!, holiday_date: v }); }} />
                  ) : (
                    <span className={`num ${r.official && r.date !== r.official ? "font-semibold text-primary" : ""}`} dir="ltr">{r.date}</span>
                  )}
                </td>
                <td className="px-4 py-2">
                  {r.approvedId
                    ? <span className="rounded bg-secondary px-2 py-0.5 text-xs font-medium text-success">معتمدة · مدفوعة</span>
                    : <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">مقترحة</span>}
                </td>
                <td className="px-2 py-2">
                  {canEdit && (r.approvedId
                    ? <Button variant="ghost" size="icon" aria-label="إلغاء الاعتماد" onClick={() => remove.mutate(r.approvedId!)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    : <Button size="sm" variant="outline" disabled={approve.isPending} onClick={() => approveOne(r)}>اعتماد</Button>)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">لا توجد عطلات لهذه السنة.</td></tr>}
          </tbody>
        </table>
      </Card>
      {canEdit && (
        <Card className="mt-3 p-3">
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); approve.mutate([{ holiday_date: add.date, official_date: null, name: add.name.trim() }]); }}>
            <div className="min-w-48 flex-1 space-y-1"><span className="text-xs text-muted-foreground">عطلة إضافية (قرار حكومي أو عطلة خاصة بالشركة)</span>
              <Input required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} placeholder="مثال: عطلة بقرار مجلس الوزراء" /></div>
            <Input required type="date" dir="ltr" className="w-44" value={add.date} onChange={(e) => setAdd({ ...add, date: e.target.value })} />
            <Button type="submit" disabled={approve.isPending}><Plus className="h-4 w-4" /> اعتماد عطلة</Button>
          </form>
        </Card>
      )}
    </>
  );
}
