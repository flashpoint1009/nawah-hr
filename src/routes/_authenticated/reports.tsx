import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BarChart3, CalendarDays, Columns3, FileSpreadsheet, HandCoins, Lock, Printer, Save, Timer, Trash2, Users, Wallet, Plane } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { ReportFiltersBar, filterSelectCls, useReportFilters } from "@/components/hr/ReportFilters";
import { usePayLock } from "@/components/hr/PayLock";
import { useDepartments, useEmployees, usePayPlans, useShifts, useSites, todayCairo, type Profile } from "@/hooks/use-hr-data";
import { usePolicyFor } from "@/hooks/use-plan-policy";
import { useSubscription } from "@/hooks/use-subscription";
import { useMe } from "@/hooks/use-me";
import { fetchAll } from "@/hooks/fetch-all";
import { summarizeRange } from "@/lib/attendance-report";
import { monthRange, rangeLabel, type DateRange } from "@/lib/date-range";
import { EMPTY_FILTERS, filterEmployees, type ReportFilters } from "@/lib/report-filters";
import { columnTotals, defaultColumns, parseSavedConfig, REPORTS, sheetRows, visibleColumns, type ReportColumn, type ReportRow, type ReportType } from "@/lib/report-center";
import type { Entitlement } from "@/lib/subscription-rules";
import logo from "@/assets/nawah-logo.png";
import { screenAllowed, reportScreen } from "@/lib/screen-access";

export const Route = createFileRoute("/_authenticated/reports")({
  staticData: { sitemap: false },
  head: () => pageHead("مركز التقارير | نواة", "نواة — مركز تقارير الموظفين والحضور والرواتب والإجازات والسلف بفلاتر وأعمدة قابلة للاختيار وإجماليات."),
  component: ReportsCenter,
});

const ICONS: Record<ReportType, typeof Users> = { employees: Users, attendance: Timer, payroll: Wallet, leaves: Plane, advances: HandCoins, requests: CalendarDays };
const NEEDS: Partial<Record<ReportType, Entitlement>> = { attendance: "advanced_reports", payroll: "payroll", advances: "advances" };
const STATUS: Record<string, string> = { pending: "قيد المراجعة", approved: "معتمد", rejected: "مرفوض", cancelled: "ملغي", active: "نشط / جارية", inactive: "غير نشط", settled: "مسددة", paid: "مسددة", draft: "مسودة", finalized: "معتمد" };
const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر", mission: "مأمورية" };
const REQ: Record<string, string> = { overtime: "عمل إضافي", permission: "إذن" };

function ReportsCenter() {
  const { data: me } = useMe();
  const sub = useSubscription();
  const { unlocked, ask } = usePayLock();
  const types = (Object.keys(REPORTS) as ReportType[]).filter((t) => !!me && screenAllowed(reportScreen(t), me, me.screens, sub.has));
  const [chosenType, setType] = useState<ReportType>("employees");
  const type = types.includes(chosenType) ? chosenType : types[0] ?? "employees";
  const [columns, setColumns] = useState<string[]>(() => defaultColumns("employees"));
  const { filters, setFilters } = useReportFilters();
  const [status, setStatus] = useState("");
  const [runId, setRunId] = useState("");
  const [range, setRange] = useState<DateRange>(() => ({ from: monthRange(todayCairo().slice(0, 7)).from, to: todayCairo() }));
  const def = REPORTS[type];

  const switchType = (t: ReportType) => { setType(t); setColumns(defaultColumns(t)); setStatus(""); };

  const company = useQuery({
    queryKey: ["tenant_name", me?.profile?.tenant_id],
    enabled: !!me?.profile?.tenant_id,
    queryFn: async () => (await supabase.from("tenants").select("name").eq("id", me!.profile!.tenant_id).maybeSingle()).data?.name ?? "",
  });

  const { rows, loading, statuses } = useReportRows(type, range, runId, setRunId);
  const { data: emps } = useEmployees();
  const filteredRows = useMemo(() => {
    const ids = new Set(filterEmployees(emps ?? [], filters).map((e) => e.id));
    return rows.filter((r) => ids.has(String(r["_uid"])) && (!status || r["_status"] === status));
  }, [rows, emps, filters, status]);

  const cols = visibleColumns(type, columns, unlocked);
  const hiddenPay = !unlocked && def.columns.some((c) => c.pay && columns.includes(c.key));
  const totals = columnTotals(filteredRows, cols);
  const period = type === "payroll" ? statuses.runLabel : def.ranged ? rangeLabel(range) : `حتى ${todayCairo()}`;

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const aoa = [[company.data ?? ""], [def.title], [period ?? ""], [], ...sheetRows(filteredRows, cols)];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(10, c.label.length + 4, c.key === "name" ? 26 : 0) }));
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, "التقرير");
    XLSX.writeFile(wb, `${def.title} - ${company.data ?? ""}.xlsx`);
  };

  const loadSaved = (cfg: unknown, t: ReportType) => {
    if (!types.includes(t)) return;
    const c = parseSavedConfig(t, cfg);
    setType(t); setColumns(c.columns);
    setFilters({ ...EMPTY_FILTERS, ...(c.filters as Partial<ReportFilters>) });
    setStatus(c.extra?.["status"] ?? "");
  };

  if (!types.length) return <p className="py-10 text-center text-muted-foreground">لا توجد تقارير متاحة لحسابك.</p>;
  return (
    <>
      <style>{"@media print{@page{size:A4 landscape;margin:10mm}}"}</style>
      <PageHeader title="مركز التقارير" subtitle="اختار التقرير والأعمدة والفلاتر، وكل تقرير بإجماليات جاهزة للطباعة وExcel." />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
        {types.map((t) => {
          const Icon = ICONS[t];
          const on = t === type;
          return (
            <button key={t} type="button" onClick={() => switchType(t)}
              className={`flex items-center gap-2 rounded-xl border p-3 text-start text-sm font-medium transition ${on ? "border-primary bg-primary text-primary-foreground shadow-card" : "bg-card hover:border-primary/50"}`}>
              <Icon className="h-4 w-4 shrink-0" /> {REPORTS[t].title.replace("تقرير ", "")}
            </button>
          );
        })}
      </div>

      <Card className="mb-4 flex flex-wrap items-center gap-2 p-3 print:hidden">
        {def.ranged && <DateRangePicker value={range} onChange={setRange} align="start" />}
        {type === "payroll" && (
          <select className={`${filterSelectCls} w-auto`} value={runId} onChange={(e) => setRunId(e.target.value)} aria-label="الكشف">
            {statuses.runs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        )}
        <ColumnPicker columns={def.columns} selected={columns} onChange={setColumns} unlocked={unlocked} />
        <SavedReports type={type} allowedTypes={types} config={{ columns, filters: { ...filters }, extra: { status } }} onLoad={loadSaved} />
        <div className="ms-auto flex gap-2">
          {hiddenPay && <Button variant="outline" size="sm" onClick={ask}><Lock className="h-4 w-4" /> إظهار أعمدة الرواتب</Button>}
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة / PDF</Button>
          <Button size="sm" onClick={exportExcel} disabled={!filteredRows.length}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
        </div>
      </Card>

      <ReportFiltersBar
        filters={filters} onChange={setFilters} onReset={() => setStatus("")}
        resultCount={filteredRows.length} totalCount={rows.length} extraCount={status ? 1 : 0}
        extra={statuses.options.length > 0 && (
          <select className={filterSelectCls} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="الحالة">
            <option value="">كل الحالات</option>
            {statuses.options.map((s) => <option key={s} value={s}>{STATUS[s] ?? s}</option>)}
          </select>
        )}
      />

      <Card className="report-sheet overflow-hidden print:rounded-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between gap-4 border-b bg-gradient-to-l from-primary/10 to-transparent px-5 py-4">
          <div>
            <p className="text-xs text-muted-foreground">{company.data}</p>
            <h2 className="text-lg font-bold">{def.title}</h2>
            <p className="num text-xs text-muted-foreground">{period} · {filteredRows.length} سجل · صدر {todayCairo()}</p>
          </div>
          <img src={logo} alt="نواة" className="h-9 w-auto" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm print:text-[10px]">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2.5 text-start font-medium">#</th>
                {cols.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2.5 text-start font-medium">{c.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredRows.map((r, i) => (
                <tr key={String(r["_id"])} className="hover:bg-muted/40 print:break-inside-avoid">
                  <td className="num px-3 py-2 text-muted-foreground">{i + 1}</td>
                  {cols.map((c) => <td key={c.key} className="num whitespace-nowrap px-3 py-2">{fmt(r[c.key], c)}</td>)}
                </tr>
              ))}
              {!filteredRows.length && (
                <tr><td colSpan={cols.length + 1} className="px-4 py-12 text-center text-muted-foreground">{loading ? "جارٍ التحميل…" : "لا توجد بيانات بهذه الفلاتر."}</td></tr>
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot className="border-t-2 border-primary/40 bg-primary/5 font-bold">
                <tr>
                  <td className="px-3 py-2.5" />
                  {cols.map((c, i) => (
                    <td key={c.key} className="num whitespace-nowrap px-3 py-2.5">
                      {i === 0 ? `الإجمالي (${filteredRows.length})` : totals[c.key] == null ? "" : fmt(totals[c.key]!, c)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
    </>
  );
}

function fmt(v: string | number | null | undefined, c: ReportColumn): string {
  if (v == null || v === "") return "—";
  if (c.kind === "money") return Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (c.kind === "number") return Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return String(v);
}

function ColumnPicker({ columns, selected, onChange, unlocked }: { columns: ReportColumn[]; selected: string[]; onChange: (c: string[]) => void; unlocked: boolean }) {
  const set = new Set(selected);
  const toggle = (k: string) => onChange(set.has(k) ? selected.filter((x) => x !== k) : [...selected, k]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm"><Columns3 className="h-4 w-4" /> الأعمدة <span className="num text-muted-foreground">({selected.length})</span></Button>
      </PopoverTrigger>
      <PopoverContent dir="rtl" align="start" className="w-80">
        <div className="mb-2 flex items-center justify-between text-xs">
          <b>اختار الأعمدة</b>
          <span className="flex gap-2">
            <button type="button" className="text-primary" onClick={() => onChange(columns.map((c) => c.key))}>الكل</button>
            <button type="button" className="text-muted-foreground" onClick={() => onChange(columns.filter((c) => c.default).map((c) => c.key))}>الافتراضي</button>
          </span>
        </div>
        <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto">
          {columns.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted">
              <Checkbox checked={set.has(c.key)} onCheckedChange={() => toggle(c.key)} />
              <span className={c.pay && !unlocked ? "text-muted-foreground" : ""}>{c.label}</span>
              {c.pay && !unlocked && <Lock className="h-3 w-3 text-muted-foreground" />}
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SavedReports({ type, allowedTypes, config, onLoad }: { type: ReportType; allowedTypes: ReportType[]; config: unknown; onLoad: (cfg: unknown, t: ReportType) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const saved = useQuery({
    queryKey: ["hr_saved_reports"],
    queryFn: async () => (await supabase.from("hr_saved_reports").select("id,name,report_type,config").order("name")).data ?? [],
  });
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("hr_saved_reports").insert({ name: name.trim(), report_type: type, config: config as never });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("اتحفظ التقرير"); setName(""); qc.invalidateQueries({ queryKey: ["hr_saved_reports"] }); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("hr_saved_reports").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hr_saved_reports"] }),
  });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm"><Save className="h-4 w-4" /> التقارير المحفوظة <span className="num text-muted-foreground">({saved.data?.length ?? 0})</span></Button>
      </PopoverTrigger>
      <PopoverContent dir="rtl" align="start" className="w-80">
        <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم للتقرير الحالي…" maxLength={80} className="h-8" />
          <Button size="sm" className="h-8" disabled={!name.trim() || save.isPending}>حفظ</Button>
        </form>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {(saved.data ?? []).filter((s) => allowedTypes.includes(s.report_type as ReportType)).map((s) => (
            <div key={s.id} className="flex items-center gap-1 rounded-md hover:bg-muted">
              <button type="button" className="flex-1 px-2 py-1.5 text-start text-sm" onClick={() => onLoad(s.config, s.report_type as ReportType)}>
                <span className="font-medium">{s.name}</span>
                <span className="block text-xs text-muted-foreground">{REPORTS[s.report_type as ReportType]?.title ?? s.report_type}</span>
              </button>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="حذف" onClick={() => remove.mutate(s.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
            </div>
          ))}
          {!saved.data?.length && <p className="py-4 text-center text-xs text-muted-foreground"><BarChart3 className="mx-auto mb-1 h-4 w-4" />لسه مفيش تقارير محفوظة.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Loads and flattens the rows of one report type. Every row carries _id, _uid (employee) and _status. */
function useReportRows(type: ReportType, range: DateRange, runId: string, setRunId: (id: string) => void) {
  const { data: emps } = useEmployees();
  const { data: sites } = useSites();
  const { data: depts } = useDepartments();
  const { data: shifts } = useShifts();
  const { data: plans } = usePayPlans();
  const { policyFor } = usePolicyFor();
  const ranged = REPORTS[type].ranged;

  const byId = useMemo(() => new Map((emps ?? []).map((e) => [e.id, e])), [emps]);
  const name = <T extends { id: string; name: string }>(list: T[] | undefined) => new Map((list ?? []).map((x) => [x.id, x.name]));
  const siteN = useMemo(() => name(sites), [sites]);
  const deptN = useMemo(() => name(depts), [depts]);
  const shiftN = useMemo(() => name(shifts), [shifts]);
  const planN = useMemo(() => new Map((plans ?? []).map((p) => [p.id, p.name])), [plans]);

  const who = (uid: string): ReportRow => {
    const e = byId.get(uid);
    return {
      _uid: uid, code: e?.employee_code ?? null, name: e?.full_name ?? null,
      department: (e?.department_id && deptN.get(e.department_id)) || null, site: (e?.site_id && siteN.get(e.site_id)) || null,
      job: e?.job_title ?? null, shift: (e?.shift_id && shiftN.get(e.shift_id)) || null,
      manager: (e?.manager_id && byId.get(e.manager_id)?.full_name) || null,
    };
  };

  const runs = useQuery({
    queryKey: ["payroll_runs_list"], enabled: type === "payroll",
    queryFn: async () => (await supabase.from("payroll_runs").select("id,period_start,period_end,status").order("period_end", { ascending: false })).data ?? [],
  });
  useEffect(() => { if (type === "payroll" && !runId && runs.data?.[0]) setRunId(runs.data[0].id); }, [type, runId, runs.data, setRunId]);

  const raw = useQuery({
    queryKey: ["report_center", type, ranged ? range : null, type === "payroll" ? runId : null],
    enabled: type !== "employees" && (type !== "payroll" || !!runId),
    queryFn: async (): Promise<Record<string, unknown>[]> => {
      if (type === "attendance") return fetchAll((a, b) => supabase.from("hr_attendance").select("id,user_id,date,status,late_minutes,overtime_minutes").gte("date", range.from).lte("date", range.to).order("id").range(a, b));
      if (type === "payroll") return fetchAll((a, b) => supabase.from("payroll_entries").select("*").eq("payroll_run_id", runId).order("id").range(a, b));
      if (type === "leaves") return fetchAll((a, b) => supabase.from("hr_leave_requests").select("*").lte("start_date", range.to).gte("end_date", range.from).order("start_date").range(a, b));
      if (type === "advances") return fetchAll((a, b) => supabase.from("hr_advances").select("*").gte("created_at", range.from).lte("created_at", range.to + "T23:59:59").order("created_at").range(a, b));
      return fetchAll((a, b) => supabase.from("hr_requests").select("*").gte("request_date", range.from).lte("request_date", range.to).order("request_date").range(a, b));
    },
  });

  const rows = useMemo<ReportRow[]>(() => {
    const list = emps ?? [];
    const visible = list.filter((e) => !e.hr_hidden);
    if (type === "employees") {
      return visible.map((e: Profile) => {
        const base = Number(e.base_salary ?? 0), nt = Number(e.non_taxable_salary ?? 0);
        return {
          ...who(e.id), _id: e.id, _status: e.is_active ? "active" : "inactive",
          plan: (e.pay_plan_id && planN.get(e.pay_plan_id)) || null, phone: e.phone, email: e.personal_email, national_id: e.national_id,
          hire_date: e.hire_date, insurance_number: e.insurance_number, status: e.is_active ? "نشط" : "غير نشط",
          education: e.education, social_status: e.social_status, military_status: e.military_status, religion: e.religion,
          base_salary: base, non_taxable: nt, gross: base + nt, insurance_wage: Number(e.insurance_wage ?? 0), bank_account: e.bank_account,
        };
      });
    }
    const data = raw.data ?? [];
    if (type === "attendance") {
      const active = visible.filter((e) => e.is_active);
      return summarizeRange(active, data as never, range, todayCairo(), (e) => policyFor(e).weekend_days).map((s) => ({
        ...who(s.user_id), _id: s.user_id, _status: null, present: s.present, late: s.late, absent: s.absent, leave: s.leave,
        mission: s.mission, holiday: s.holiday, off: s.off, late_minutes: s.lateMinutes, overtime_minutes: s.overtimeMinutes, unrecorded: s.unrecorded,
      }));
    }
    return data.map((r) => {
      const g = (k: string) => r[k] as never;
      const num = (k: string) => Number(r[k] ?? 0);
      const base = { ...who(g("user_id")), _id: g("id"), _status: g("status") ?? null, status: STATUS[g("status")] ?? g("status") ?? null };
      if (type === "payroll") {
        const e = byId.get(g("user_id"));
        return {
          ...base, worked_days: num("worked_days"), paid_days: num("paid_days"), absent_days: num("absent_days"),
          base_salary: num("base_salary"), non_taxable: num("non_taxable_salary"), gross: num("gross_salary"), bonuses: num("bonuses"),
          overtime: num("overtime_earnings"), late_ded: num("late_deductions"), absence_ded: num("absence_deductions"), penalty_ded: num("penalty_deductions"),
          advance_ded: num("advance_deduction"), medical: num("medical_insurance"), si_emp: num("social_insurance_emp"), si_comp: num("social_insurance_comp"),
          tax: num("income_tax"), other_ded: num("other_deductions") + num("purchases_deduction"), net: num("net_salary"),
          insurance_number: e?.insurance_number ?? null, bank_account: e?.bank_account ?? null,
        };
      }
      if (type === "leaves") return { ...base, type: LEAVE[g("leave_type")] ?? g("leave_type"), from: g("start_date"), to: g("end_date"), days: num("days"), paid_days: num("paid_days"), unpaid_days: num("unpaid_days"), reason: g("reason") };
      if (type === "advances") {
        const cnt = num("installments_count");
        return { ...base, date: String(g("created_at")).slice(0, 10), amount: num("total_amount"), installments: cnt, installment: cnt ? Math.round((num("total_amount") / cnt) * 100) / 100 : 0 };
      }
      return { ...base, type: REQ[g("kind")] ?? g("kind"), date: g("request_date"), minutes: num("minutes"), reason: g("reason") };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, emps, raw.data, range, policyFor, siteN, deptN, shiftN, planN, byId]);

  const options = useMemo(() => [...new Set(rows.map((r) => r["_status"]).filter((s): s is string => typeof s === "string"))], [rows]);
  const runList = (runs.data ?? []).map((r) => ({ id: r.id, label: `${r.period_start} → ${r.period_end} · ${STATUS[r.status] ?? r.status}` }));
  const runLabel = runList.find((r) => r.id === runId)?.label ?? "";

  return { rows, loading: raw.isLoading, statuses: { options: type === "employees" ? ["active", "inactive"] : options, runs: runList, runLabel } };
}
