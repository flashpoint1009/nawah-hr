import { useMemo, useState, type ReactNode } from "react";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/hr/AppShell";
import { useDepartments, useEmployees, useShifts, useSites } from "@/hooks/use-hr-data";
import { activeFilterCount, EMPTY_FILTERS, jobTitles, NONE, type ReportFilters } from "@/lib/report-filters";

export function useReportFilters() {
  const [filters, setFilters] = useState<ReportFilters>(EMPTY_FILTERS);
  return { filters, setFilters, reset: () => setFilters(EMPTY_FILTERS) };
}

const selectCls = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm";

/** Filter bar shared by every report: search by name/code, branch, department, shift, job, direct manager, plus screen-specific extras. */
export function ReportFiltersBar({
  filters, onChange, extra, extraCount = 0, resultCount, totalCount, onReset,
}: {
  filters: ReportFilters;
  onChange: (f: ReportFilters) => void;
  extra?: ReactNode;
  extraCount?: number;
  resultCount?: number;
  totalCount?: number;
  /** Also clears the screen-specific extra filters. */
  onReset?: () => void;
}) {
  const { data: emps } = useEmployees();
  const { data: sites } = useSites();
  const { data: depts } = useDepartments();
  const { data: shifts } = useShifts();
  const jobs = useMemo(() => jobTitles(emps ?? []), [emps]);
  const managers = useMemo(() => {
    const ids = new Set((emps ?? []).map((e) => e.manager_id).filter(Boolean));
    return (emps ?? []).filter((e) => ids.has(e.id)).sort((a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? "", "ar"));
  }, [emps]);
  const set = (k: keyof ReportFilters) => (v: string) => onChange({ ...filters, [k]: v });
  const count = activeFilterCount(filters) + extraCount;

  return (
    <Card className="mb-4 p-3 print:hidden">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={filters.q} onChange={(e) => set("q")(e.target.value)} placeholder="بحث بالاسم أو الكود أو الهاتف أو الرقم القومي…" className="ps-9" aria-label="بحث" />
        </div>
        <select className={selectCls} value={filters.siteId} onChange={(e) => set("siteId")(e.target.value)} aria-label="الفرع">
          <option value="">كل الفروع</option>
          {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={NONE}>بدون فرع</option>
        </select>
        <select className={selectCls} value={filters.departmentId} onChange={(e) => set("departmentId")(e.target.value)} aria-label="القسم">
          <option value="">كل الأقسام</option>
          {(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          <option value={NONE}>بدون قسم</option>
        </select>
        <select className={selectCls} value={filters.shiftId} onChange={(e) => set("shiftId")(e.target.value)} aria-label="الوردية">
          <option value="">كل الورديات</option>
          {(shifts ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={NONE}>بدون وردية</option>
        </select>
        <select className={selectCls} value={filters.jobTitle} onChange={(e) => set("jobTitle")(e.target.value)} aria-label="الوظيفة">
          <option value="">كل الوظائف</option>
          {jobs.map((j) => <option key={j} value={j}>{j}</option>)}
        </select>
        <select className={selectCls} value={filters.managerId} onChange={(e) => set("managerId")(e.target.value)} aria-label="المدير المباشر">
          <option value="">كل المديرين</option>
          {managers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          <option value={NONE}>بدون مدير مباشر</option>
        </select>
        {extra}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5" />
          {count ? `${count} فلتر مفعّل` : "بدون فلاتر"}
          {resultCount != null && <> · <b className="num text-foreground">{resultCount}</b>{totalCount != null && <> من <span className="num">{totalCount}</span></>} نتيجة</>}
        </span>
        {count > 0 && (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => { onChange({ ...EMPTY_FILTERS }); onReset?.(); }}>
            <X className="h-3.5 w-3.5" /> مسح الفلاتر
          </Button>
        )}
      </div>
    </Card>
  );
}

export const filterSelectCls = selectCls;
