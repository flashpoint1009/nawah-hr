import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { annualPayroll } from "@/lib/hr-workspace";
import type { DateRange } from "@/lib/date-range";
import { useMe } from "@/hooks/use-me";
import { StatusBadge } from "./AppShell";

const monthLabel = (m: string) => new Intl.DateTimeFormat("ar-EG", { month: "long", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`));

export function PayrollCalendar({ month, startDay, range, onSelect }: { month: string; startDay: number; range: DateRange; onSelect: (r: DateRange) => void }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const { data: me } = useMe();
  const query = useQuery({
    queryKey: ["payroll_run", "calendar", me?.tenantId, year],
    enabled: !!me?.tenantId,
    queryFn: async () => {
      const { data, error } = await supabase.from("payroll_runs").select("id,period_start,period_end,status").gte("period_end", `${year}-01-01`).lte("period_end", `${year}-12-31`).order("period_end");
      if (error) throw error;
      return data ?? [];
    },
  });
  const cycles = useMemo(() => annualPayroll(year, startDay, query.data ?? []), [year, startDay, query.data]);
  const selectedMonth = cycles.find(c => c.cycle.from === range.from && c.cycle.to === range.to)?.month ?? "";
  return <section aria-label="تقويم الرواتب السنوي" className="mb-6 border-y py-5 print:hidden">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5 text-primary" />تقويم الرواتب السنوي</h2>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="السنة السابقة" onClick={() => setYear(y => y - 1)}><ChevronRight /></Button>
        <span className="num min-w-12 text-center font-semibold">{year}</span>
        <Button variant="outline" size="icon" aria-label="السنة التالية" onClick={() => setYear(y => y + 1)}><ChevronLeft /></Button>
        <Select value={selectedMonth} onValueChange={m => { const c = cycles.find(x => x.month === m); if (c) onSelect(c.cycle); }}>
          <SelectTrigger aria-label="اختر دورة شهر" className="num w-40 cursor-pointer">
            <SelectValue placeholder={query.isPending ? "جارٍ التحميل…" : "اختر الشهر"}>{selectedMonth ? monthLabel(selectedMonth) : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {cycles.map(c => {
              const st = query.isPending ? "pending" : c.run ? c.run.status : "";
              return <SelectItem key={c.month} value={c.month} className="num">
                <span className="flex items-center gap-2">
                  <span className="font-medium">{monthLabel(c.month)}</span>
                  <span dir="ltr" className="text-[10px] text-muted-foreground">{c.cycle.from} → {c.cycle.to}</span>
                  {query.isPending ? <span className="text-xs text-muted-foreground">…</span> : c.run ? <StatusBadge status={st} /> : <span className="text-xs text-muted-foreground">لم يُنشأ</span>}
                </span>
              </SelectItem>;
            })}
          </SelectContent>
        </Select>
      </div>
    </div>
    {query.isError ? <p role="alert" className="text-sm text-destructive">تعذر تحميل حالات المسيرات. <Button variant="link" onClick={() => query.refetch()}>إعادة المحاولة</Button></p> : null}
  </section>;
}
