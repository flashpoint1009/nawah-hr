import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { annualPayroll } from "@/lib/hr-workspace";
import type { DateRange } from "@/lib/date-range";
import { useMe } from "@/hooks/use-me";
import { StatusBadge } from "./AppShell";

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
  return <section aria-label="تقويم الرواتب السنوي" className="mb-6 border-y py-5 print:hidden">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5 text-primary" />تقويم الرواتب السنوي</h2><div className="flex items-center gap-3"><Button variant="outline" size="icon" aria-label="السنة السابقة" onClick={() => setYear(y => y - 1)}><ChevronRight /></Button><span className="num min-w-12 text-center font-semibold">{year}</span><Button variant="outline" size="icon" aria-label="السنة التالية" onClick={() => setYear(y => y + 1)}><ChevronLeft /></Button></div></div>
    {query.isError ? <p role="alert" className="text-sm text-destructive">تعذر تحميل حالات المسيرات. <Button variant="link" onClick={() => query.refetch()}>إعادة المحاولة</Button></p> : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{annualPayroll(year, startDay, query.data ?? []).map(c => {
      const selected = range.from === c.cycle.from && range.to === c.cycle.to;
      const label = new Intl.DateTimeFormat("ar-EG", { month: "long", timeZone: "UTC" }).format(new Date(`${c.month}-01T12:00:00Z`));
      return <Button key={c.month} variant="outline" aria-pressed={selected} aria-label={`دورة ${label} ${year}`} onClick={() => onSelect(c.cycle)} className={`h-auto min-h-24 min-w-0 flex-col items-start gap-2 whitespace-normal rounded-lg p-3 text-start ${selected ? "border-primary bg-secondary ring-1 ring-primary" : "bg-card"}`}><span className="text-sm font-semibold">{label}</span><span dir="ltr" className="num text-[10px] text-muted-foreground">{c.cycle.from} → {c.cycle.to}</span>{query.isPending ? <span className="text-xs text-muted-foreground">جارٍ التحميل…</span> : c.run ? <StatusBadge status={c.run.status} /> : <span className="text-xs text-muted-foreground">لم يُنشأ</span>}</Button>;
    })}</div>}
  </section>;
}