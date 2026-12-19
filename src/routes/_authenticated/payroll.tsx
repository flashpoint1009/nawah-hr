import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, CalendarDays, Download, Printer, Receipt, RefreshCw, Shield, ShieldCheck, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { SecretPayField, usePayLock } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { PayslipCard } from "@/components/hr/PayslipCard";
import { filterSelectCls, ReportFiltersBar, useReportFilters } from "@/components/hr/ReportFilters";
import { useMe } from "@/hooks/use-me";
import { todayCairo, useDepartments, useEmployees, usePayPlans } from "@/hooks/use-hr-data";
import { fetchAll } from "@/hooks/fetch-all";
import { computePayrollEntry, planMedicalInsurance, restDayOvertimeMinutes } from "@/lib/payroll-engine";
import { planItemTotals, type PayPlanItem } from "@/lib/pay-plan-rules";
import { capDayMinutes, chargeableLateness } from "@/lib/lateness-policy";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { usePolicyFor } from "@/hooks/use-plan-policy";
import { attendancePaidDays, daysLeftInCycle, payrollCycle, payrollMonthOf, withoutHolidays } from "@/lib/payroll-cycle";
import { employeeRowFilter } from "@/lib/report-filters";
import { bankCsv, DED_COLS, EARN_COLS, paidByBank, reviewSheet, sheetRow, sheetTotals, type PaymentMode, type SheetRow } from "@/lib/payroll-sheet";
import { rangeDays, type DateRange } from "@/lib/date-range";
import { screenAllowed } from "@/lib/screen-access";
import { PayrollCalendar } from "@/components/hr/PayrollCalendar";
import { SortTh, sortRows, type SortState } from "@/components/hr/SortHeader";

export const Route = createFileRoute("/_authenticated/payroll")({
  staticData: { sitemap: false },
  head: () => pageHead("توليد الرواتب | نواة", "نواة — توليد واعتماد وطباعة كشف الرواتب حسب دورة الشركة والحضور."),
  component: Payroll,
});

type Entry = NonNullable<ReturnType<typeof useEntries>["data"]>[number];
type Emp = NonNullable<ReturnType<typeof useEmployees>["data"]>[number];

const fmt = (v: number) => v.toLocaleString("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const STATUS_AR: Record<string, string> = { present: "حاضر", late: "متأخر", absent: "غائب", leave: "إجازة", mission: "مأمورية", holiday: "عطلة", off: "راحة" };
const timeAr = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }) : "—");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function useEntries(runId: string | undefined) {
  return useQuery({
    queryKey: ["payroll_entries", runId],
    enabled: !!runId,
    queryFn: async () => fetchAll((f, t) => supabase.from("payroll_entries").select("*").eq("payroll_run_id", runId!).order("id").range(f, t)),
  });
}

function Payroll() {
  const { data: me } = useMe();
  const can = (key: string) => !!me && screenAllowed(key, me, me.screens);
  const { data: emps } = useEmployees();
  const { data: depts } = useDepartments();
  const { data: plans } = usePayPlans();
  const { unlocked } = usePayLock();
  const qc = useQueryClient();
  const tenants = useQuery({
    queryKey: ["tenant_name", me?.profile?.tenant_id],
    enabled: !!me?.profile?.tenant_id,
    queryFn: async () => (await supabase.from("tenants").select("name").eq("id", me!.profile!.tenant_id!).single()).data?.name ?? "—",
  });

  const { policy } = useCompanyPolicy();
  const { policyFor } = usePolicyFor();
  const startDay = policy.cycle_start_day;
  const thisMonth = payrollMonthOf(todayCairo(), startDay);
  const [picked, setPicked] = useState<DateRange | null>(null);
  const range = picked ?? payrollCycle(thisMonth, startDay);
  const start = range.from, end = range.to;
  const payMonth = payrollMonthOf(end, startDay);
  const dueMonth = `${payMonth}-01`;
  const lastMonth = (() => { const [y, m] = thisMonth.split("-").map(Number) as [number, number]; return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); })();

  const [scopeDept, setScopeDept] = useState("all");
  const [scopeEmp, setScopeEmp] = useState("all");
  const { filters, setFilters } = useReportFilters();
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("all");
  const [showEarn, setShowEarn] = useState(false);
  const [showDed, setShowDed] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [attFor, setAttFor] = useState<Entry | null>(null);
  const [slipFor, setSlipFor] = useState<Entry | null>(null);
  const [sheetView, setSheetView] = useState<"sheet" | "insurance">("sheet");
  const [sort, setSort] = useState<SortState>(null);

  const deptName = useMemo(() => new Map((depts ?? []).map((d) => [d.id, d.name])), [depts]);
  const empById = useMemo(() => new Map((emps ?? []).map((e) => [e.id, e])), [emps]);

  const saveCycle = useMutation({
    mutationFn: async (day: number) => {
      const { error } = await supabase.from("payroll_settings").upsert({ tenant_id: me!.profile!.tenant_id, cycle_start_day: day, updated_by: me!.user.id, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ دورة الرواتب"); setPicked(null); qc.invalidateQueries({ queryKey: ["payroll_settings"] }); },
    onError: (e) => toast.error(e.message),
  });

  const run = useQuery({
    queryKey: ["payroll_run", start, end],
    queryFn: async () => (await supabase.from("payroll_runs").select("*").eq("period_start", start).eq("period_end", end).maybeSingle()).data,
  });
  const runId = run.data?.id;
  const entries = useEntries(runId);
  const status = run.data?.status;
  const isDraft = !run.data || status === "draft";

  const staffAll = (emps ?? []).filter((e) => e.is_active && !e.hr_file_pending && !e.hr_hidden);
  const scopeStaff = staffAll.filter((e) => (scopeDept === "all" || e.department_id === scopeDept) && (scopeEmp === "all" || e.id === scopeEmp));

  const generate = useMutation({
    mutationFn: async () => {
      if (!isDraft) throw new Error("الكشف معتمد ولا يمكن إعادة توليده");
      if (!scopeStaff.length) throw new Error("لا يوجد موظفون في الاختيار");
      const tenant_id = me!.profile!.tenant_id;
      let id = runId;
      if (!id) {
        const { data, error } = await supabase.from("payroll_runs").insert({ tenant_id, period_start: start, period_end: end, created_by: me!.user.id }).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const [att, lv, fp, inst, adv, cover, planItems, hol] = await Promise.all([
        fetchAll((f, t) => supabase.from("hr_attendance").select("id,user_id,date,status,late_minutes,overtime_minutes,early_leave_minutes").gte("date", start).lte("date", end).order("id").range(f, t)),
        supabase.from("hr_leave_requests").select("user_id,unpaid_days").eq("status", "approved").gte("start_date", start).lte("start_date", end),
        supabase.from("hr_forgotten_punches").select("user_id,date,penalty_days").gte("date", start).lte("date", end),
        supabase.from("hr_advance_installments").select("advance_id,amount,status").eq("due_month", dueMonth).eq("status", "pending"),
        supabase.from("hr_advances").select("id,user_id,status").in("status", ["approved", "disbursed"]),
        supabase.from("hr_leave_requests").select("user_id,start_date,end_date").eq("status", "approved").lte("start_date", end).gte("end_date", start),
        supabase.from("hr_pay_plan_items").select("plan_id,kind,label,amount,is_percent"),
        supabase.from("hr_official_holidays").select("holiday_date").gte("holiday_date", start).lte("holiday_date", end),
      ]);
      if (hol.error) throw hol.error;
      // Rule: only company-approved official holidays count, and they are never deducted.
      const holidays = (hol.data ?? []).map((h) => h.holiday_date);
      const today = todayCairo();
      const total = <T,>(rows: T[] | null, pick: (r: T) => number, match: (r: T) => boolean) => (rows ?? []).filter(match).reduce((s, r) => s + pick(r), 0);

      const rows = scopeStaff.map((e) => {
        const a = att.filter((r) => r.user_id === e.id);
        const advIds = new Set((adv.data ?? []).filter((x) => x.user_id === e.id).map((x) => x.id));
        const plan = plans?.find((p) => p.id === e.pay_plan_id);
        const byAttendance = e.pay_basis !== "monthly" && !plan?.attendance_exempt;
        const pol = policyFor(e);
        const days = attendancePaidDays({
          cycle: { from: start, to: end }, today, hireDate: e.hire_date, startDate: pol.attendance_start_date, rows: a, holidays, weekendDays: pol.weekend_days,
          approvedLeave: (cover.data ?? []).filter((l) => l.user_id === e.id).map((l) => ({ start: l.start_date, end: l.end_date })),
        });
        const unpaid = byAttendance ? (pol.unrecorded_day_unpaid ? days.unrecordedDays : 0) + days.beforeHireDays : 0;
        // Rule: a stored day can never charge more late/early minutes than one working day — corrupt punches are capped, not passed to money.
        const charged = capDayMinutes(withoutHolidays(a, holidays), (policy.work_hours_per_day || 8) * 60);
        const lateMinutes = charged.reduce((s, r) => s + r.late_minutes, 0);
        const earlyMinutes = charged.reduce((s, r) => s + (r.early_leave_minutes ?? 0), 0);
        const overtimeMinutes = a.reduce((s, r) => s + r.overtime_minutes, 0);
        const c = computePayrollEntry({
          baseSalary: Number(e.base_salary), nonTaxableSalary: Number(e.non_taxable_salary), insuranceWage: Number(e.insurance_wage),
          absentDays: days.absentDays, unpaidDays: unpaid,
          daysPerMonth: policy.salary_day_divisor, hoursPerDay: policy.work_hours_per_day,
          unpaidLeaveDays: total(lv.data, (r) => Number(r.unpaid_days), (r) => r.user_id === e.id),
          penaltyDays: total(withoutHolidays(fp.data ?? [], holidays), (r) => Number(r.penalty_days), (r) => r.user_id === e.id),
          lateMinutes: lateMinutes + earlyMinutes, overtimeMinutes,
          overtimeRestMinutes: restDayOvertimeMinutes(a, holidays, pol.weekend_days),
          lateCharge: chargeableLateness(charged, pol),
          ...(() => {
            const t = planItemTotals((planItems.data ?? []).filter((x) => plan && x.plan_id === plan.id) as PayPlanItem[], Number(e.base_salary));
            return { planEarnings: t.earnings, planDeductions: t.deductions };
          })(),
          medicalInsurance: planMedicalInsurance(plan, Number(e.base_salary)),
          advanceDue: total(inst.data, (r) => Number(r.amount), (r) => advIds.has(r.advance_id)),
          plan: plan ? {
            overtime_rate: Number(plan.overtime_rate), overtime_rest_rate: Number(plan.overtime_rest_rate ?? 2), absence_deduction_multiplier: Number(plan.absence_deduction_multiplier),
            late_deduction_enabled: plan.late_deduction_enabled, late_deduction_multiplier: Number(plan.late_deduction_multiplier),
            attendance_exempt: plan.attendance_exempt || e.pay_basis === "monthly",
            social_insurance_enabled: plan.social_insurance_enabled, income_tax_enabled: plan.income_tax_enabled,
          } : { attendance_exempt: e.pay_basis === "monthly" },
        });
        return {
          payroll_run_id: id!, user_id: e.id, ...c,
          worked_days: days.workedDays, paid_days: days.paidDays, unpaid_days: unpaid, absent_days: days.absentDays, leave_days: days.leaveDays,
          late_minutes: lateMinutes, early_leave_minutes: earlyMinutes, overtime_minutes: overtimeMinutes,
        };
      });
      const ids = rows.map((r) => r.user_id);
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await supabase.from("payroll_entries").delete().eq("payroll_run_id", id!).in("user_id", ids.slice(i, i + 200));
        if (error) throw error;
      }
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from("payroll_entries").insert(rows.slice(i, i + 200));
        if (error) throw error;
      }
      const all = await fetchAll((f, t) => supabase.from("payroll_entries").select("id,gross_salary,net_salary").eq("payroll_run_id", id!).order("id").range(f, t));
      await supabase.from("payroll_runs").update({
        total_gross: all.reduce((s, r) => s + Number(r.gross_salary), 0),
        total_net: all.reduce((s, r) => s + Number(r.net_salary), 0),
      }).eq("id", id!);
      return rows.length;
    },
    onSuccess: (n) => { toast.success(`تم توليد ${n} موظف`); qc.invalidateQueries({ queryKey: ["payroll_run"] }); qc.invalidateQueries({ queryKey: ["payroll_entries"] }); },
    onError: (e) => toast.error(e.message),
  });

  const finalize = useMutation({
    mutationFn: async () => {
      // Closing the run and deducting installments happen together in the database, or not at all.
      const { error } = await supabase.rpc("hr_finalize_payroll", { _run: runId!, _due_month: dueMonth });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الاعتماد النهائي وقفل حضور الفترة"); setReviewOpen(false); qc.invalidateQueries({ queryKey: ["payroll_run"] }); },
    onError: (e) => toast.error(e.message),
  });

  const markPaid = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("payroll_runs").update({ status: "paid" }).eq("id", runId!);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم تأكيد الصرف"); qc.invalidateQueries({ queryKey: ["payroll_run"] }); },
    onError: (e) => toast.error(e.message),
  });

  const removeDraft = useMutation({
    mutationFn: async () => {
      const { error: e1 } = await supabase.from("payroll_entries").delete().eq("payroll_run_id", runId!);
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("payroll_runs").delete().eq("id", runId!);
      if (e2) throw e2;
    },
    onSuccess: () => { toast.success("تم حذف الكشف"); setReviewOpen(false); qc.invalidateQueries({ queryKey: ["payroll_run"] }); qc.invalidateQueries({ queryKey: ["payroll_entries"] }); },
    onError: (e) => toast.error(e.message),
  });

  const all = entries.data ?? [];
  const keep = employeeRowFilter(emps ?? [], filters);
  const view = all
    .filter((r) => empById.get(r.user_id)?.hr_hidden !== true)
    .filter((r) => keep(r.user_id))
    .filter((r) => paymentMode === "all" || (paymentMode === "bank") === paidByBank(empById.get(r.user_id)?.bank_account))
    .sort((a, b) => String(empById.get(a.user_id)?.employee_code ?? "").localeCompare(String(empById.get(b.user_id)?.employee_code ?? ""), "en", { numeric: true }));
  const data = view.map((r) => ({ r, c: sheetRow(r), e: empById.get(r.user_id) }));
  const sheetAccessors = useMemo(() => {
    const a: Record<string, (row: (typeof data)[number]) => string | number> = {
      code: ({ e }) => String(e?.employee_code ?? ""),
      name: ({ e }) => e?.full_name ?? "",
      dept: ({ e }) => deptName.get(e?.department_id ?? "") ?? e?.department_name ?? "",
      earnings: ({ c }) => Number(c.earnings),
      deductions: ({ c }) => Number(c.deductions),
      net: ({ c }) => Number(c.net),
      bank: ({ e }) => e?.bank_account ?? "",
      worked: ({ r }) => Number(r.worked_days),
      late: ({ r }) => Number(r.late_minutes) + Number(r.early_leave_minutes),
      leave: ({ r }) => Number(r.leave_days),
      share: ({ r }) => Number(r.social_insurance_comp),
    };
    for (const [, k] of EARN_COLS) a[k] = ({ c }) => Number(c[k]);
    for (const [, k] of DED_COLS) a[k] = ({ c }) => Number(c[k]);
    return a;
  }, [deptName]);
  const sortedData = useMemo(() => sortRows(data, sort, sheetAccessors), [data, sort, sheetAccessors]);
  const totals = sheetTotals(view);
  const sum = (k: keyof SheetRow) => data.reduce((a, x) => a + x.c[k], 0);
  // Rule: days after the generation date are not judged, so a sheet made before the cycle ends cannot be finalized.
  const cairoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const daysLeft = daysLeftInCycle({ from: start, to: end }, todayCairo());
  const generatedOn = all.length ? all.map((r) => cairoDay(String(r.created_at))).sort()[0]! : null;
  const staleDays = generatedOn ? daysLeftInCycle({ from: start, to: end }, generatedOn) : 0;
  const issues = useMemo(() => {
    const base = reviewSheet(all, empById);
    if (daysLeft > 0) base.unshift({ severity: "blocker", user_id: null, message: `الدورة لسه مخلصتش — فاضل ${daysLeft} يوم لحد ${end}. الأيام دي لسه ما اتحسبتش (لا راحة ولا خصم)، اعتمد بعد نهاية الدورة وأعد التوليد.` });
    else if (staleDays > 0) base.unshift({ severity: "blocker", user_id: null, message: `الكشف اتولّد يوم ${generatedOn} قبل نهاية الدورة — آخر ${staleDays} يوم ما اتحسبوش. اضغط «إعادة توليد» قبل الاعتماد.` });
    return base;
  }, [all, empById, daysLeft, staleDays, generatedOn, end]);
  const blockers = issues.filter((i) => i.severity === "blocker").length;

  const requireUnlocked = () => { if (!unlocked) { toast.error("أظهر الرواتب أولًا بالرمز السري"); return false; } return true; };

  const exportBank = () => {
    if (!requireUnlocked()) return;
    const csv = bankCsv(data.map(({ r, c, e }) => ({ code: String(e?.employee_code ?? ""), name: e?.full_name ?? r.user_id, bank_account: e?.bank_account, net: c.net })));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `bank-${start}_${end}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const printHtml = (title: string, body: string) => {
    const w = window.open("", "_blank", "width=1100,height=900");
    if (!w) { toast.error("اسمح بفتح نافذة الطباعة من المتصفح"); return; }
    w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      body{font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;color:#15384a;margin:24px}h1{font-size:18px}h2{font-size:15px;margin:0}
      table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cfdde1;padding:4px 6px;text-align:right;white-space:nowrap}
      th{background:#eef5f6}.slip{page-break-after:always;border:1px solid #cfdde1;border-radius:10px;padding:16px;margin-bottom:16px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.net{background:#167f79;color:#fff;padding:10px 14px;border-radius:8px;display:flex;justify-content:space-between;margin-top:12px;font-weight:700}
      .sig{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;text-align:center;font-size:11px}.sig div{border-top:1px solid #999;padding-top:6px}
      .band{display:flex;justify-content:space-between;align-items:center;background:#15384a;color:#fff;border-radius:8px;padding:12px 16px}.band h2{font-size:17px;margin:2px 0 0}.band small{opacity:.8}.per{font-size:11px;text-align:left}
      .info{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0;font-size:12px}.info small{display:block;color:#6b8590;font-size:10px}
      .stats{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:12px}.st{border:1px solid #cfdde1;border-radius:8px;text-align:center;padding:6px}.st b{display:block;font-size:15px}.st span{font-size:10px;color:#6b8590}
      td.n{text-align:left}.tot td{font-weight:700;background:#eef5f6}
      @media print{.slip:last-child{page-break-after:auto}}</style></head><body>${body}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const printSheet = () => {
    if (!requireUnlocked()) return;
    const head = ["م", "كود الموظف", "الأسم", "الادارة", ...EARN_COLS.map(([l]) => l), "إجمالى الاستحقاقات", ...DED_COLS.map(([l]) => l), "إجمالي الاستقطاعات", "الصافي", "ارقام الحسابات", "ايام العمل"];
    const rows = data.map(({ r, c, e }, i) => [i + 1, e?.employee_code, e?.full_name, deptName.get(e?.department_id ?? "") ?? "—", ...EARN_COLS.map(([, k]) => fmt(c[k])), fmt(c.earnings), ...DED_COLS.map(([, k]) => fmt(c[k])), fmt(c.deductions), fmt(c.net), e?.bank_account ?? "—", Number(r.worked_days)]);
    printHtml(`كشف الرواتب ${start} إلى ${end}`, `<h1>كشف الرواتب — من ${start} إلى ${end}</h1><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  };

  const slipHtml = (r: Entry, e: Emp | undefined) => {
    const c = sheetRow(r);
    const line = (l: string, v: number) => `<tr><td>${esc(l)}</td><td class="n">${fmt(v)}</td></tr>`;
    const ded = DED_COLS.filter(([, k]) => c[k] !== 0);
    const stat = (l: string, v: number) => `<div class="st"><b>${v}</b><span>${esc(l)}</span></div>`;
    return `<div class="slip"><div class="band"><div><small>قسيمة راتب</small><h2>${esc(e?.full_name)}</h2></div><div class="per">من ${start}<br>إلى ${end}</div></div>
      <div class="info"><div><small>الكود</small>${esc(e?.employee_code)}</div><div><small>الوظيفة</small>${esc(e?.job_title ?? "—")}</div><div><small>الإدارة</small>${esc(deptName.get(e?.department_id ?? "") ?? "—")}</div><div><small>الرقم التأميني</small>${esc(e?.insurance_number || "—")}</div></div>
      <div class="stats">${stat("أيام العمل", Number(r.worked_days))}${stat("مدفوعة", Number(r.paid_days))}${stat("بلا تسجيل", Number(r.unpaid_days))}${stat("إجازات", Number(r.leave_days))}${stat("تأخير (د)", Number(r.late_minutes) + Number(r.early_leave_minutes))}</div>
      <div class="grid"><table><thead><tr><th colspan="2">المستحقات</th></tr></thead><tbody>${line("الأجر", c.basic)}${line("العمل الإضافي", c.extra)}${line("مكافآت وبدلات", c.bonus)}<tr class="tot"><td>الإجمالي</td><td class="n">${fmt(c.earnings)}</td></tr></tbody></table>
      <table><thead><tr><th colspan="2">الاستقطاعات</th></tr></thead><tbody>${ded.map(([l, k]) => line(l, c[k])).join("") || `<tr><td colspan="2">لا توجد</td></tr>`}<tr class="tot"><td>الإجمالي</td><td class="n">${fmt(c.deductions)}</td></tr></tbody></table></div>
      <div class="net"><span>صافي الراتب المستحق</span><span>${fmt(c.net)} ج.م</span></div>
      <div class="sig"><div>توقيع الموظف</div><div>اعتماد الموارد البشرية</div></div></div>`;
  };
  const printInsurance = () => {
    if (!requireUnlocked()) return;
    const head = ["م", "كود", "الاسم", "الإدارة", "الرقم التأميني", "الأجر التأميني", "حصة الموظف 11%", "حصة صاحب العمل 18.75%", "إجمالي الاشتراك", "كسب العمل"];
    const rows = data.map(({ r, e }, i) => [i + 1, e?.employee_code, e?.full_name, deptName.get(e?.department_id ?? "") ?? "—", e?.insurance_number || "—", fmt(Number(e?.insurance_wage ?? 0)), fmt(Number(r.social_insurance_emp)), fmt(Number(r.social_insurance_comp)), fmt(Number(r.social_insurance_emp) + Number(r.social_insurance_comp)), fmt(Number(r.income_tax))]);
    const tot = ["", "", "الإجمالي", "", "", fmt(data.reduce((a, x) => a + Number(x.e?.insurance_wage ?? 0), 0)), fmt(totals.insE), fmt(totals.insEr), fmt(totals.insE + totals.insEr), fmt(totals.tax)];
    printHtml(`تقرير التأمينات ${start} إلى ${end}`, `<h1>تقرير التأمينات والضرائب — من ${start} إلى ${end}</h1><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr>${tot.map((v) => `<th>${esc(v)}</th>`).join("")}</tr></tfoot></table>`);
  };
  const printAllSlips = () => {
    if (!requireUnlocked() || !data.length || !confirm(`طباعة ${data.length} قسيمة للموظفين المطابقين للفلاتر؟`)) return;
    printHtml(`قسائم الرواتب ${start} إلى ${end}`, data.map(({ r, e }) => slipHtml(r, e)).join(""));
  };

  const companyName = me?.profile?.tenant_id ? (tenants.data ?? "—") : "—";
  const formHeader = (formNo: string, title: string) =>
    `<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
      <div><b>${esc(companyName)}</b><br><small>نموذج رقم (${formNo}) — الهيئة العامة للتأمينات الاجتماعية</small></div>
      <div style="text-align:left"><small>عن شهر: ${esc(payMonth)}</small><br><small>الفترة: ${start} إلى ${end}</small></div>
    </div><h1>${esc(title)}</h1>`;
  const sigBlock = `<div style="display:flex;justify-content:space-between;margin-top:24px;font-size:12px"><div>مسؤول شؤون العاملين<br><br>التوقيع: ………………</div><div>المدير المالي<br><br>التوقيع: ………………</div><div>اعتماد الإدارة<br><br>التوقيع: ………………</div></div>`;

  /** نموذج (1): بيان بأجور العاملين الخاضعين للتأمينات. */
  const printForm1 = () => {
    if (!requireUnlocked()) return;
    const head = ["م", "الرقم التأميني", "الاسم", "الوظيفة", "تاريخ التعيين", "الأجر التأميني الشهري"];
    const insuredRows = data.filter(({ r }) => Number(r.social_insurance_emp) > 0 || Number(r.social_insurance_comp) > 0);
    const rows = insuredRows.map(({ e }, i) => [i + 1, e?.insurance_number || "—", e?.full_name, e?.job_title ?? "—", e?.hire_date ?? "—", fmt(Number(e?.insurance_wage ?? 0))]);
    const tot = ["", "", "الإجمالي", "", "", fmt(insuredRows.reduce((a, x) => a + Number(x.e?.insurance_wage ?? 0), 0))];
    printHtml(`نموذج 1 — بيان أجور العاملين ${payMonth}`,
      `${formHeader("1", "بيان بأجور العاملين الخاضعين لأحكام قانون التأمينات الاجتماعية رقم 148 لسنة 2019")}
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr>${tot.map((v) => `<th>${esc(v)}</th>`).join("")}</tr></tfoot></table>${sigBlock}`);
  };

  /** نموذج (2): بيان الاشتراكات الشهرية المستحقة. */
  const printForm2 = () => {
    if (!requireUnlocked()) return;
    const head = ["م", "الرقم التأميني", "الاسم", "الأجر التأميني", "حصة العامل 11%", "حصة صاحب العمل 18.75%", "إجمالي الاشتراك"];
    const insuredRows = data.filter(({ r }) => Number(r.social_insurance_emp) > 0 || Number(r.social_insurance_comp) > 0);
    const rows = insuredRows.map(({ r, e }, i) => [i + 1, e?.insurance_number || "—", e?.full_name, fmt(Number(e?.insurance_wage ?? 0)), fmt(Number(r.social_insurance_emp)), fmt(Number(r.social_insurance_comp)), fmt(Number(r.social_insurance_emp) + Number(r.social_insurance_comp))]);
    const w = insuredRows.reduce((a, x) => a + Number(x.e?.insurance_wage ?? 0), 0);
    const se = insuredRows.reduce((a, x) => a + Number(x.r.social_insurance_emp), 0);
    const sr = insuredRows.reduce((a, x) => a + Number(x.r.social_insurance_comp), 0);
    const tot = ["", "", "الإجمالي", fmt(w), fmt(se), fmt(sr), fmt(se + sr)];
    printHtml(`نموذج 2 — بيان الاشتراكات الشهرية ${payMonth}`,
      `${formHeader("2", "بيان بالاشتراكات الشهرية المستحقة عن العاملين — قانون 148 لسنة 2019")}
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody>
      <tfoot><tr>${tot.map((v) => `<th>${esc(v)}</th>`).join("")}</tr></tfoot></table>
      <p style="font-size:12px;margin-top:8px">ملاحظة: نموذج (6) أُلغي بقانون العمل رقم 14 لسنة 2025 ولم يعد مطلوبًا.</p>${sigBlock}`);
  };

  const th = "whitespace-nowrap border-x p-2 text-start font-medium";
  const td = "num whitespace-nowrap border-x p-2";
  const toggleTh = `${th} cursor-pointer select-none bg-primary/10 text-primary hover:bg-primary/20`;
  const money = (v: number) => <SecretPayField value={v} suffix="" />;

  return (
    <>
      <PageHeader
        title="الرواتب والعمليات المالية"
        pay
        action={
          <div className="flex items-center gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => { qc.invalidateQueries({ queryKey: ["payroll_run"] }); qc.invalidateQueries({ queryKey: ["payroll_entries"] }); }}><RefreshCw className="h-4 w-4" /> تحديث</Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة الصفحة</Button>
          </div>
        }
      />

      <PayrollCalendar month={thisMonth} startDay={startDay} range={range} onSelect={(r) => { setPicked(r); setReviewOpen(false); setAttFor(null); setSlipFor(null); }} />
      <Card className="mb-4 overflow-hidden">
        <div className="border-b p-4">
          <h2 className="font-semibold">توليد الرواتب</h2>
          <p className="text-xs text-muted-foreground">أنشئ دورة لفترة وموظفين محددين — دورة الشركة الحالية {startDay > 1 ? `من ${startDay} إلى ${startDay - 1}` : "الشهر الميلادي"}، والراتب بالحضور (اليوم = الراتب ÷ 30)</p>
        </div>

        {reviewOpen && (
          <section aria-label="مراجعة كشف الرواتب" className="space-y-3 border-b bg-muted/20 p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">مراجعة قبل الاعتماد</h3><Button variant="ghost" size="sm" onClick={() => setReviewOpen(false)}><X className="h-4 w-4" /> إغلاق</Button></div>
            <p className="text-sm">{all.length} موظف · <span className="text-destructive">{blockers} أخطاء مانعة</span> · {issues.length - blockers} تنبيهات</p>
            <ul className="max-h-72 divide-y overflow-auto rounded-lg border bg-card">
              {issues.map((i, k) => (
                <li key={k} className={`px-3 py-2 text-sm ${i.severity === "blocker" ? "text-destructive" : "text-muted-foreground"}`}>
                  <strong className="text-foreground">{i.user_id ? empById.get(i.user_id)?.full_name ?? "موظف" : "الكشف"}</strong> · {i.message}
                </li>
              ))}
              {!issues.length && <li className="px-3 py-4 text-center text-sm text-success">لا توجد ملاحظات — الكشف جاهز للاعتماد</li>}
            </ul>
            <Button disabled={blockers > 0 || finalize.isPending} onClick={() => { if (confirm("راجعت التنبيهات وأوافق على الاعتماد النهائي وقفل الفترة؟")) finalize.mutate(); }}>
              <ShieldCheck className="h-4 w-4" /> اعتماد نهائي بعد المراجعة
            </Button>
          </section>
        )}

        <div className="space-y-3 border-b bg-muted/20 p-4 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">الفترة</span>
            <DateRangePicker value={range} onChange={setPicked} align="start" presets={false} />
            <Button size="sm" variant={!picked || (picked.from === payrollCycle(thisMonth, startDay).from && picked.to === payrollCycle(thisMonth, startDay).to) ? "default" : "outline"} onClick={() => setPicked(payrollCycle(thisMonth, startDay))}>دورة هذا الشهر</Button>
            <Button size="sm" variant={picked && picked.from === payrollCycle(lastMonth, startDay).from && picked.to === payrollCycle(lastMonth, startDay).to ? "default" : "outline"} onClick={() => setPicked(payrollCycle(lastMonth, startDay))}>دورة الشهر الماضي</Button>
            {me?.isHr && (
              <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={startDay} onChange={(e) => saveCycle.mutate(Number(e.target.value))} aria-label="دورة الرواتب">
                <option value={1}>دورة الشركة: الشهر الميلادي</option>
                {[20, 21, 22, 23, 24, 25, 26, 27, 28].map((d) => <option key={d} value={d}>دورة الشركة: من {d} إلى {d - 1}</option>)}
              </select>
            )}
            {run.data && <StatusBadge status={run.data.status} />}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <select className={filterSelectCls} value={scopeDept} onChange={(e) => { setScopeDept(e.target.value); if (e.target.value !== "all") setScopeEmp("all"); }} aria-label="إدارة التوليد">
              <option value="all">كل الإدارات</option>
              {(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select className={filterSelectCls} value={scopeEmp} onChange={(e) => { setScopeEmp(e.target.value); if (e.target.value !== "all") setScopeDept("all"); }} aria-label="موظف التوليد">
              <option value="all">كل الموظفين</option>
              {staffAll.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.employee_code ? ` — ${e.employee_code}` : ""}</option>)}
            </select>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {me?.isHr && isDraft && (
                <Button onClick={() => generate.mutate()} disabled={generate.isPending}>{generate.isPending ? "جارٍ التوليد..." : runId ? "إعادة توليد" : "توليد الكشف"}</Button>
              )}
              {me?.isHr && runId && status === "draft" && <Button variant="outline" onClick={() => setReviewOpen(true)}><ShieldCheck className="h-4 w-4" /> مراجعة الكشف</Button>}
              {me?.isHr && runId && status === "draft" && (
                <Button variant="destructive" onClick={() => { if (confirm("حذف كشف الرواتب غير المعتمد ده؟")) removeDraft.mutate(); }} disabled={removeDraft.isPending}><Trash2 className="h-4 w-4" /> {removeDraft.isPending ? "جارٍ الحذف..." : "حذف الكشف"}</Button>
              )}
              {me?.isHr && runId && status === "finalized" && <Button onClick={() => markPaid.mutate()} disabled={markPaid.isPending}><Banknote className="h-4 w-4" /> تأكيد الصرف</Button>}
              {runId && (status === "finalized" || status === "paid") && <span className="rounded-md bg-muted px-3 py-2 text-sm">🔒 معتمد — لا يمكن حذفه أو تعديله</span>}
              {runId && can("payroll:bank") && <Button variant="outline" onClick={exportBank}><Download className="h-4 w-4" /> تصدير بنكي</Button>}
              {runId && <Button variant="outline" onClick={printAllSlips} disabled={!data.length}><Printer className="h-4 w-4" /> طباعة كل القسائم ({data.length})</Button>}
              {runId && <Button variant="outline" onClick={printSheet}><Printer className="h-4 w-4" /> طباعة</Button>}
            </div>
          </div>
        </div>

        {isDraft && (daysLeft > 0 || staleDays > 0) && (
          <div role="status" className="border-b bg-gold-soft px-4 py-2 text-sm print:hidden">
            {daysLeft > 0
              ? `تنبيه: الدورة بتنتهي ${end} — فاضل ${daysLeft} يوم لسه ما جاش، فمش هيتخصم ولا هيتحسب راحة. الاعتماد النهائي متاح بعد نهاية الدورة وإعادة التوليد.`
              : `تنبيه: الكشف ده اتولّد قبل نهاية الدورة (${generatedOn}) — آخر ${staleDays} يوم ما اتحسبوش. اضغط «إعادة توليد».`}
          </div>
        )}

        {!runId ? (
          <div className="p-10 text-center text-muted-foreground">{run.isPending ? "جارٍ التحميل…" : "لم يتم توليد كشف لهذه الفترة والاختيار بعد"}</div>
        ) : (
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="عرض الكشف">
                {([["sheet", "كشف الرواتب", Receipt], ["insurance", "تقرير التأمينات والضرائب", Shield]] as const).filter(([k]) => k === "sheet" || can("payroll:insurance")).map(([k, l, Icon]) => (
                  <button key={k} type="button" role="tab" aria-selected={sheetView === k} onClick={() => setSheetView(k)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${sheetView === k ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground"}`}>
                    <Icon className="h-4 w-4" /> {l}
                  </button>
                ))}
              </div>
              {sheetView === "insurance" && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={printInsurance}><Printer className="h-4 w-4" /> طباعة تقرير التأمينات</Button>
                  {can("payroll:form1") && <Button variant="outline" size="sm" onClick={printForm1}><Printer className="h-4 w-4" /> نموذج (1) أجور العاملين</Button>}
                  {can("payroll:form2") && <Button variant="outline" size="sm" onClick={printForm2}><Printer className="h-4 w-4" /> نموذج (2) الاشتراكات الشهرية</Button>}
                </div>
              )}
            </div>

            <ReportFiltersBar
              filters={filters}
              onChange={setFilters}
              extraCount={paymentMode !== "all" ? 1 : 0}
              onReset={() => setPaymentMode("all")}
              resultCount={view.length}
              totalCount={all.length}
              extra={
                <select className={filterSelectCls} value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)} aria-label="طريقة صرف الراتب">
                  <option value="all">طريقة الصرف: الكل</option>
                  <option value="bank">البنك</option>
                  <option value="cash">النقدي</option>
                </select>
              }
            />

            {sheetView === "insurance" ? <InsuranceSheet data={data} deptName={deptName} money={money} th={th} td={td} /> : (<>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              {([
                ["إجمالي", totals.gross, ""], ["تأمينات موظف", totals.insE, "bg-gold-soft/60"], ["تأمينات صاحب العمل", totals.insEr, "bg-gold-soft/60"],
                ["تأمين طبي", totals.med, "bg-gold-soft/60"], ["ضريبة دخل", totals.tax, "bg-destructive/5"], ["صافي الرواتب", totals.net, "bg-secondary"],
              ] as const).map(([l, v, cls]) => (
                <div key={l} className={`rounded-xl border p-3 ${cls}`}>
                  <div className="text-xs text-muted-foreground">{l}</div>
                  <div className={`mt-1 text-lg font-bold ${l === "صافي الرواتب" ? "text-success" : ""}`}><SecretPayField value={v} /></div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className={th}>م</th>
                    <SortTh label="كود الموظف" sortKey="code" sort={sort} onSort={setSort} />
                    <SortTh label="الأسم" sortKey="name" sort={sort} onSort={setSort} />
                    <SortTh label="الادارة" sortKey="dept" sort={sort} onSort={setSort} />
                    {showEarn && EARN_COLS.map(([l, k]) => <SortTh key={k} label={l} sortKey={k} sort={sort} onSort={setSort} />)}
                    <th className={toggleTh} onClick={() => setShowEarn((v) => !v)} title="اضغط لإظهار/إخفاء التفاصيل">إجمالى الاستحقاقات {showEarn ? "▴" : "▾"}</th>
                    {showDed && DED_COLS.map(([l, k]) => <SortTh key={k} label={l} sortKey={k} sort={sort} onSort={setSort} />)}
                    <th className={toggleTh} onClick={() => setShowDed((v) => !v)} title="اضغط لإظهار/إخفاء التفاصيل">إجمالي الاستقطاعات {showDed ? "▴" : "▾"}</th>
                    <SortTh label="الصافي" sortKey="net" sort={sort} onSort={setSort} />
                    <SortTh label="ارقام الحسابات" sortKey="bank" sort={sort} onSort={setSort} />
                    <SortTh label="ايام العمل" sortKey="worked" sort={sort} onSort={setSort} />
                    <SortTh label="ساعات تأخير/انصراف (د)" sortKey="late" sort={sort} onSort={setSort} />
                    <SortTh label="الاجازة المستخدمة" sortKey="leave" sort={sort} onSort={setSort} />
                    <SortTh label="حصة الشركة" sortKey="share" sort={sort} onSort={setSort} />
                    <th className={`${th} print:hidden`} />
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map(({ r, c, e }, i) => (
                    <tr key={r.id} className="border-t hover:bg-muted/30">
                      <td className={td}>{i + 1}</td>
                      <td className={td} dir="ltr">{e?.employee_code ?? "—"}</td>
                      <td className="whitespace-nowrap border-x p-2 font-medium">{e?.full_name ?? "—"}</td>
                      <td className="whitespace-nowrap border-x p-2 text-muted-foreground">{deptName.get(e?.department_id ?? "") ?? e?.department_name ?? "—"}</td>
                      {showEarn && EARN_COLS.map(([l, k]) => <td key={l} className={td}>{money(c[k])}</td>)}
                      <td className={`${td} bg-primary/5 font-semibold`}>{money(c.earnings)}</td>
                      {showDed && DED_COLS.map(([l, k]) => <td key={l} className={`${td} text-destructive`}>{money(c[k])}</td>)}
                      <td className={`${td} bg-primary/5 font-semibold text-destructive`}>{money(c.deductions)}</td>
                      <td className={`${td} font-bold ${c.net < 0 ? "text-destructive" : "text-success"}`}>{money(c.net)}</td>
                      <td className={td} dir="ltr">{unlocked ? e?.bank_account || "—" : e?.bank_account ? "••••" : "—"}</td>
                      <td className={td}>{Number(r.worked_days)}{Number(r.unpaid_days) > 0 && <span className="ms-1 text-destructive" title="أيام بلا تسجيل تُخصم من الراتب">(خصم {Number(r.unpaid_days)})</span>}</td>
                      <td className={td}>{Number(r.late_minutes) + Number(r.early_leave_minutes)}</td>
                      <td className={td}>{Number(r.leave_days)}</td>
                      <td className={td}>{money(Number(r.social_insurance_comp))}</td>
                      <td className="whitespace-nowrap p-2 print:hidden">
                        <div className="flex items-center justify-end gap-3">
                          <button type="button" onClick={() => setAttFor(r)} className="flex items-center gap-1 text-muted-foreground hover:text-primary"><CalendarDays className="h-3.5 w-3.5" /> الحضور اليومي</button>
                          <button type="button" onClick={() => setSlipFor(r)} className="flex items-center gap-1 text-primary"><Receipt className="h-3.5 w-3.5" /> سليب</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!data.length && <tr><td colSpan={30} className="p-8 text-center text-muted-foreground">{all.length ? "لا توجد نتائج مطابقة للفلاتر." : "الكشف فارغ."}</td></tr>}
                </tbody>
                {data.length > 0 && (
                  <tfoot className="bg-muted/40 font-semibold">
                    <tr className="border-t">
                      <td className={td} colSpan={4}>الإجمالي</td>
                      {showEarn && EARN_COLS.map(([l, k]) => <td key={l} className={td}>{money(sum(k))}</td>)}
                      <td className={td}>{money(sum("earnings"))}</td>
                      {showDed && DED_COLS.map(([l, k]) => <td key={l} className={td}>{money(sum(k))}</td>)}
                      <td className={td}>{money(sum("deductions"))}</td>
                      <td className={td}>{money(sum("net"))}</td>
                      <td className={td} colSpan={4} />
                      <td className={td}>{money(totals.insEr)}</td>
                      <td className="print:hidden" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            </>)}
          </div>
        )}
      </Card>

      {attFor && <AttendanceModal entry={attFor} emp={empById.get(attFor.user_id)} range={range} onClose={() => setAttFor(null)} />}

      <Dialog open={!!slipFor} onOpenChange={(o) => !o && setSlipFor(null)}>
        <DialogContent dir="rtl" className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>قسيمة راتب {empById.get(slipFor?.user_id ?? "")?.full_name} — من {start} إلى {end}</DialogTitle></DialogHeader>
          {slipFor && (
            <div className="space-y-3">
              <PayslipCard entry={slipFor} emp={empById.get(slipFor.user_id)} department={deptName.get(empById.get(slipFor.user_id)?.department_id ?? "")} period={{ from: start, to: end }} status={status} />
              <Button variant="outline" onClick={() => { if (requireUnlocked()) printHtml("قسيمة راتب", slipHtml(slipFor, empById.get(slipFor.user_id))); }}><Printer className="h-4 w-4" /> طباعة القسيمة</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

    </>
  );
}

function AttendanceModal({ entry, emp, range, onClose }: { entry: Entry; emp: Emp | undefined; range: DateRange; onClose: () => void }) {
  const rows = useQuery({
    queryKey: ["payroll_attendance", entry.user_id, range.from, range.to],
    queryFn: async () => (await supabase.from("hr_attendance").select("date,status,check_in_at,check_out_at,late_minutes,early_leave_minutes").eq("user_id", entry.user_id).gte("date", range.from).lte("date", range.to).order("date")).data ?? [],
  });
  const { policyFor } = usePolicyFor();
  const weekend = policyFor(emp).weekend_days;
  const byDate = new Map((rows.data ?? []).map((r) => [r.date, r]));
  const list = rangeDays(range).map((d) => ({ d, r: byDate.get(d) }));
  const present = list.filter((x) => x.r && ["present", "late", "mission"].includes(x.r.status)).length;
  const lateDays = list.filter((x) => (x.r?.late_minutes ?? 0) > 0).length;
  const lateMin = list.reduce((s, x) => s + (x.r?.late_minutes ?? 0), 0);
  const early = list.reduce((s, x) => s + (x.r?.early_leave_minutes ?? 0), 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>حضور {emp?.full_name} — من {range.from} إلى {range.to}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["أيام حضور", present, "bg-secondary"], ["أيام تأخير", lateDays, "bg-gold-soft"], ["دقائق تأخير", lateMin, "bg-gold-soft"], ["انصراف مبكر (د)", early, "bg-gold-soft"]] as const).map(([l, v, cls]) => (
            <div key={l} className={`rounded-lg p-3 ${cls}`}><div className="text-xs text-muted-foreground">{l}</div><div className="num text-xl font-bold">{v}</div></div>
          ))}
        </div>
        <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted text-muted-foreground"><tr>{["التاريخ", "الحالة", "وقت الدخول", "وقت الخروج", "تأخير (د)", "انصراف مبكر (د)"].map((h) => <th key={h} className="p-2 text-start font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {list.map(({ d, r }) => (
                <tr key={d} className={!r ? "text-muted-foreground" : ""}>
                  <td className="num p-2" dir="ltr">{d}</td>
                  <td className="p-2">{r ? STATUS_AR[r.status] ?? r.status : weekend.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) ? "راحة أسبوعية" : d > todayCairo() ? "لم يأتِ بعد" : "بلا تسجيل"}</td>
                  <td className="num p-2">{timeAr(r?.check_in_at ?? null)}</td>
                  <td className="num p-2">{timeAr(r?.check_out_at ?? null)}</td>
                  <td className="num p-2">{r?.late_minutes ?? 0}</td>
                  <td className="num p-2">{r?.early_leave_minutes ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InsuranceSheet({ data, deptName, money, th, td }: {
  data: { r: Entry; e: Emp | undefined }[]; deptName: Map<string, string>; money: (v: number) => ReactNode; th: string; td: string;
}) {
  const [sort, setSort] = useState<SortState>(null);
  const insAccessors: Record<string, (row: { r: Entry; e: Emp | undefined }) => string | number> = {
    code: ({ e }) => String(e?.employee_code ?? ""),
    name: ({ e }) => e?.full_name ?? "",
    dept: ({ e }) => deptName.get(e?.department_id ?? "") ?? e?.department_name ?? "",
    ins_no: ({ e }) => String(e?.insurance_number ?? ""),
    ins_wage: ({ e }) => Number(e?.insurance_wage ?? 0),
    ins_emp: ({ r }) => Number(r.social_insurance_emp),
    ins_comp: ({ r }) => Number(r.social_insurance_comp),
    ins_total: ({ r }) => Number(r.social_insurance_emp) + Number(r.social_insurance_comp),
    tax: ({ r }) => Number(r.income_tax),
  };
  const sorted = useMemo(() => sortRows(data, sort, insAccessors), [data, sort]);
  const insured = data.filter(({ r }) => Number(r.social_insurance_emp) > 0);
  const wages = data.reduce((a, { e }) => a + Number(e?.insurance_wage ?? 0), 0);
  const emp = data.reduce((a, { r }) => a + Number(r.social_insurance_emp), 0);
  const comp = data.reduce((a, { r }) => a + Number(r.social_insurance_comp), 0);
  const tax = data.reduce((a, { r }) => a + Number(r.income_tax), 0);
  const missing = insured.filter(({ e }) => !e?.insurance_number).length;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border p-3"><div className="text-xs text-muted-foreground">مؤمَّن عليهم</div><div className="num mt-1 text-lg font-bold">{insured.length.toLocaleString("ar-EG")} / {data.length.toLocaleString("ar-EG")}</div></div>
        {([["إجمالي الأجور التأمينية", wages, ""], ["حصة الموظفين (11%)", emp, "bg-gold-soft/60"], ["حصة صاحب العمل (18.75%)", comp, "bg-gold-soft/60"], ["إجمالي الاشتراكات", emp + comp, "bg-secondary"], ["ضريبة كسب العمل", tax, "bg-destructive/5"]] as const).map(([l, v, cls]) => (
          <div key={l} className={`rounded-xl border p-3 ${cls}`}><div className="text-xs text-muted-foreground">{l}</div><div className="mt-1 text-lg font-bold">{money(v)}</div></div>
        ))}
      </div>
      {missing > 0 && <p className="rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">{missing.toLocaleString("ar-EG")} موظف عليه اشتراك تأمينات من غير رقم تأميني في ملفه.</p>}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className={th}>م</th>
              <SortTh label="كود الموظف" sortKey="code" sort={sort} onSort={setSort} />
              <SortTh label="الأسم" sortKey="name" sort={sort} onSort={setSort} />
              <SortTh label="الادارة" sortKey="dept" sort={sort} onSort={setSort} />
              <SortTh label="الرقم التأميني" sortKey="ins_no" sort={sort} onSort={setSort} />
              <SortTh label="الأجر التأميني" sortKey="ins_wage" sort={sort} onSort={setSort} />
              <SortTh label="حصة الموظف 11%" sortKey="ins_emp" sort={sort} onSort={setSort} />
              <SortTh label="حصة صاحب العمل 18.75%" sortKey="ins_comp" sort={sort} onSort={setSort} />
              <SortTh label="إجمالي الاشتراك" sortKey="ins_total" sort={sort} onSort={setSort} />
              <SortTh label="ضريبة كسب العمل" sortKey="tax" sort={sort} onSort={setSort} />
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ r, e }, i) => {
              const share = Number(r.social_insurance_emp);
              return (
                <tr key={r.id} className="border-t hover:bg-muted/30">
                  <td className={td}>{i + 1}</td>
                  <td className={td} dir="ltr">{e?.employee_code ?? "—"}</td>
                  <td className="whitespace-nowrap border-x p-2 font-medium">{e?.full_name ?? "—"}</td>
                  <td className="whitespace-nowrap border-x p-2 text-muted-foreground">{deptName.get(e?.department_id ?? "") ?? e?.department_name ?? "—"}</td>
                  <td className={`${td} ${share > 0 && !e?.insurance_number ? "text-destructive" : ""}`} dir="ltr">{e?.insurance_number || (share > 0 ? "ناقص" : "—")}</td>
                  <td className={td}>{money(Number(e?.insurance_wage ?? 0))}</td>
                  <td className={td}>{money(share)}</td>
                  <td className={td}>{money(Number(r.social_insurance_comp))}</td>
                  <td className={`${td} bg-primary/5 font-semibold`}>{money(share + Number(r.social_insurance_comp))}</td>
                  <td className={`${td} text-destructive`}>{money(Number(r.income_tax))}</td>
                </tr>
              );
            })}
            {!data.length && <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">لا توجد نتائج مطابقة للفلاتر.</td></tr>}
          </tbody>
          {data.length > 0 && (
            <tfoot className="bg-muted/40 font-semibold">
              <tr className="border-t">
                <td className={td} colSpan={5}>الإجمالي</td>
                <td className={td}>{money(wages)}</td><td className={td}>{money(emp)}</td><td className={td}>{money(comp)}</td>
                <td className={td}>{money(emp + comp)}</td><td className={td}>{money(tax)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
