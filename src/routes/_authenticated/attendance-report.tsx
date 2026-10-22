import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { monthRange, rangeDays, type DateRange } from "@/lib/date-range";
import { useEmployees, useSites, todayCairo } from "@/hooks/use-hr-data";
import { dailySeries, matchesSearch, reportCsv, summarizeRange } from "@/lib/attendance-report";

export const Route = createFileRoute("/_authenticated/attendance-report")({
  staticData: { sitemap: false },
  head: () => pageHead("تقرير الحضور | نواة", "نواة — تقرير الحضور لأي فترة من – إلى لإدارة الموارد البشرية والرواتب داخل الشركة."),
  component: AttendanceReport,
});

function AttendanceReport() {
  const { data: emps } = useEmployees();
  const { data: sites } = useSites();
  const [range, setRange] = useState<DateRange>(() => ({ from: monthRange(todayCairo().slice(0, 7)).from, to: todayCairo() }));
  const [siteId, setSiteId] = useState("");
  const [q, setQ] = useState("");

  const rows = useQuery({
    queryKey: ["attendance_range", range.from, range.to],
    queryFn: async () => {
      const out: { user_id: string; date: string; status: string; late_minutes: number; overtime_minutes: number }[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("hr_attendance").select("id,user_id,date,status,late_minutes,overtime_minutes")
          .gte("date", range.from).lte("date", range.to).order("id").range(from, from + 999);
        if (error) throw error;
        out.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });

  const filtered = useMemo(
    () =>
      (emps ?? [])
        .filter((e) => e.is_active && !e.hr_hidden)
        .filter((e) => !siteId || e.site_id === siteId)
        .filter((e) => matchesSearch(e, q)),
    [emps, siteId, q],
  );

  const summaries = useMemo(
    () => summarizeRange(filtered, rows.data ?? [], range, todayCairo()),
    [filtered, rows.data, range],
  );
  const series = useMemo(() => dailySeries(rows.data ?? [], range), [rows.data, range]);
  const maxVal = Math.max(1, ...series.map((d) => Math.max(d.present, d.absent, d.leave)));
  const names = useMemo(() => new Map((emps ?? []).map((e) => [e.id, e.full_name ?? e.id])), [emps]);
  const days = rangeDays(range);

  const download = () => {
    const blob = new Blob([reportCsv(names, summaries)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `attendance-${range.from}_${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader
        title="تقرير الحضور"
        subtitle="تجميع أي فترة من – إلى لكل موظف مع مرشحات وتصدير"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker value={range} onChange={setRange} />
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">كل المواقع</option>
              {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو الكود…" className="w-48" />
            <Button variant="outline" onClick={download} disabled={!summaries.length}><Download className="h-4 w-4" /> تصدير CSV</Button>
          </div>
        }
      />

      <Card className="mb-6 p-5">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">منحنى الفترة — حاضر / غائب / إجازة</h2>
        <div className="flex h-40 items-end gap-[3px]" dir="ltr">
          {series.map((d) => (
            <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end gap-[2px]" title={`${d.date}: حاضر ${d.present}، غائب ${d.absent}، إجازة ${d.leave}`}>
              <div className="w-full rounded-sm bg-primary/80" style={{ height: `${(d.present / maxVal) * 100}%` }} />
              <div className="w-full rounded-sm bg-destructive/70" style={{ height: `${(d.absent / maxVal) * 100}%` }} />
              <div className="w-full rounded-sm bg-gold/80" style={{ height: `${(d.leave / maxVal) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-muted-foreground" dir="ltr">
          <span>{days[0]}</span><span>{days[days.length - 1]}</span>
        </div>
        <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-primary/80" /> حاضر</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-destructive/70" /> غائب</span>
          <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-gold/80" /> إجازة</span>
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{["الموظف", "حاضر", "متأخر", "غائب", "إجازة", "مأمورية", "دقائق تأخير", "دقائق إضافي", "بلا تسجيل", ""].map((h) => <th key={h} className="px-3 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {summaries.map((s) => (
              <tr key={s.user_id} className="hover:bg-muted/40">
                <td className="px-3 py-2 font-medium">{names.get(s.user_id)}</td>
                <td className="num px-3 py-2 text-success">{s.present}</td>
                <td className="num px-3 py-2 text-gold">{s.late}</td>
                <td className="num px-3 py-2 text-destructive">{s.absent}</td>
                <td className="num px-3 py-2">{s.leave}</td>
                <td className="num px-3 py-2">{s.mission}</td>
                <td className="num px-3 py-2">{s.lateMinutes}</td>
                <td className="num px-3 py-2">{s.overtimeMinutes}</td>
                <td className={`num px-3 py-2 ${s.unrecorded > 0 ? "font-semibold text-destructive" : ""}`}>{s.unrecorded}</td>
                <td className="px-2"><Link to="/employees/$id" params={{ id: s.user_id }} className="text-xs text-primary hover:underline">الملف</Link></td>
              </tr>
            ))}
            {!summaries.length && <tr><td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">لا توجد بيانات مطابقة للمرشحات.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
