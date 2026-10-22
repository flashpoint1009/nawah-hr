import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Lock, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useEmployees, useNameOf, usePayPlans } from "@/hooks/use-hr-data";
import { computePayrollEntry } from "@/lib/payroll-engine";
import { attendancePaidDays, payrollCycle } from "@/lib/payroll-cycle";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";
import { fetchAll } from "@/hooks/fetch-all";
import { todayCairo } from "@/hooks/use-hr-data";
import { ReportFiltersBar, useReportFilters } from "@/components/hr/ReportFilters";
import { employeeRowFilter } from "@/lib/report-filters";

export const Route = createFileRoute("/_authenticated/payroll")({
  staticData: { sitemap: false },
  head: () => pageHead("مسير الرواتب | نواة", "نواة — مسير الرواتب لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Payroll,
});

function Payroll() {
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const { data: plans } = usePayPlans();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const [ym, setYm] = useState(todayCairo().slice(0, 7));
  const settings = useQuery({
    queryKey: ["payroll_settings"],
    queryFn: async () => (await supabase.from("payroll_settings").select("cycle_start_day").maybeSingle()).data,
  });
  const startDay = settings.data?.cycle_start_day ?? 1;
  const { from: start, to: end } = payrollCycle(ym, startDay);
  const dueMonth = `${ym}-01`;
  const saveCycle = useMutation({
    mutationFn: async (day: number) => {
      const { error } = await supabase.from("payroll_settings").upsert({ tenant_id: me!.profile!.tenant_id, cycle_start_day: day, updated_by: me!.user.id, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ دورة الرواتب"); qc.invalidateQueries({ queryKey: ["payroll_settings"] }); },
    onError: (e) => toast.error(e.message),
  });
  const { filters, setFilters } = useReportFilters();

  const run = useQuery({
    queryKey: ["payroll_run", start],
    queryFn: async () => (await supabase.from("payroll_runs").select("*").eq("period_start", start).maybeSingle()).data,
  });
  const entries = useQuery({
    queryKey: ["payroll_entries", run.data?.id],
    enabled: !!run.data?.id,
    queryFn: async () => (await supabase.from("payroll_entries").select("*").eq("payroll_run_id", run.data!.id)).data ?? [],
  });

  const generate = useMutation({
    mutationFn: async () => {
      const tenant_id = me!.profile!.tenant_id;
      let runId = run.data?.id;
      if (run.data && run.data.status !== "draft") throw new Error("المسير معتمد ولا يمكن إعادة توليده");
      if (!runId) {
        const { data, error } = await supabase.from("payroll_runs").insert({ tenant_id, period_start: start, period_end: end, created_by: me!.user.id }).select("id").single();
        if (error) throw error;
        runId = data.id;
      }
      const [att, lv, fp, inst, adv, cover] = await Promise.all([
        fetchAll((f, t) => supabase.from("hr_attendance").select("id,user_id,date,status,late_minutes,overtime_minutes").gte("date", start).lte("date", end).order("id").range(f, t)),
        supabase.from("hr_leave_requests").select("user_id,unpaid_days").eq("status", "approved").gte("start_date", start).lte("start_date", end),
        supabase.from("hr_forgotten_punches").select("user_id,penalty_days").gte("date", start).lte("date", end),
        supabase.from("hr_advance_installments").select("advance_id,amount,status").eq("due_month", dueMonth).eq("status", "pending"),
        supabase.from("hr_advances").select("id,user_id,status").in("status", ["approved", "disbursed"]),
        supabase.from("hr_leave_requests").select("user_id,start_date,end_date").eq("status", "approved").lte("start_date", end).gte("end_date", start),
      ]);
      const holidays = [...new Set([start.slice(0, 4), end.slice(0, 4)])].flatMap((y) => egyptHolidaysFor(Number(y)).map((h) => h.holiday_date));
      const today = todayCairo();
      const sum = <T,>(rows: T[] | null, uid: string, pick: (r: T) => number, match: (r: T) => boolean) =>
        (rows ?? []).filter(match).reduce((s, r) => s + pick(r), 0);

      await supabase.from("payroll_entries").delete().eq("payroll_run_id", runId);
      const staff = (emps ?? []).filter((e) => e.is_active && !e.hr_file_pending && !e.hr_hidden);
      const rows = staff.map((e) => {
        const a = att.filter((r) => r.user_id === e.id);
        const advIds = new Set((adv.data ?? []).filter((x) => x.user_id === e.id).map((x) => x.id));
        const plan = plans?.find((p) => p.id === e.pay_plan_id);
        const byAttendance = e.pay_basis !== "monthly" && !plan?.attendance_exempt;
        const days = byAttendance
          ? attendancePaidDays({
              cycle: { from: start, to: end }, today, hireDate: e.hire_date, rows: a, holidays,
              approvedLeave: (cover.data ?? []).filter((l) => l.user_id === e.id).map((l) => ({ start: l.start_date, end: l.end_date })),
            })
          : null;
        const c = computePayrollEntry({
          unpaidDays: days ? days.unrecordedDays + days.beforeHireDays : 0,
          baseSalary: Number(e.base_salary),
          nonTaxableSalary: Number(e.non_taxable_salary),
          insuranceWage: Number(e.insurance_wage),
          absentDays: a.filter((r) => r.status === "absent").length,
          unpaidLeaveDays: sum(lv.data, e.id, (r) => Number(r.unpaid_days), (r) => r.user_id === e.id),
          penaltyDays: sum(fp.data, e.id, (r) => Number(r.penalty_days), (r) => r.user_id === e.id),
          lateMinutes: a.reduce((s, r) => s + r.late_minutes, 0),
          overtimeMinutes: a.reduce((s, r) => s + r.overtime_minutes, 0),
          advanceDue: sum(inst.data, e.id, (r) => Number(r.amount), (r) => advIds.has(r.advance_id)),
          plan: plan ? {
            overtime_rate: Number(plan.overtime_rate), absence_deduction_multiplier: Number(plan.absence_deduction_multiplier),
            late_deduction_enabled: plan.late_deduction_enabled, late_deduction_multiplier: Number(plan.late_deduction_multiplier),
            monthly_late_grace_minutes: plan.monthly_late_grace_minutes, attendance_exempt: plan.attendance_exempt || e.pay_basis === "monthly",
            social_insurance_enabled: plan.social_insurance_enabled, income_tax_enabled: plan.income_tax_enabled,
          } : { attendance_exempt: e.pay_basis === "monthly" },
        });
        return { payroll_run_id: runId!, user_id: e.id, ...c };
      });
      if (rows.length) {
        const { error } = await supabase.from("payroll_entries").insert(rows);
        if (error) throw error;
      }
      await supabase.from("payroll_runs").update({
        total_gross: rows.reduce((s, r) => s + r.gross_salary, 0),
        total_net: rows.reduce((s, r) => s + r.net_salary, 0),
      }).eq("id", runId!);
    },
    onSuccess: () => { toast.success("تم توليد المسير"); qc.invalidateQueries({ queryKey: ["payroll_run"] }); qc.invalidateQueries({ queryKey: ["payroll_entries"] }); },
    onError: (e) => toast.error(e.message),
  });

  const finalize = useMutation({
    mutationFn: async () => {
      const id = run.data!.id;
      const { error } = await supabase.from("payroll_runs").update({ status: "finalized", finalized_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      const { data: adv } = await supabase.from("hr_advances").select("id").in("status", ["approved", "disbursed"]);
      const ids = (adv ?? []).map((a) => a.id);
      if (ids.length) await supabase.from("hr_advance_installments").update({ status: "deducted", payroll_run_id: id, settled_at: new Date().toISOString() }).eq("due_month", dueMonth).eq("status", "pending").in("advance_id", ids);
    },
    onSuccess: () => { toast.success("تم الاعتماد النهائي وقفل حضور الفترة"); qc.invalidateQueries({ queryKey: ["payroll_run"] }); },
    onError: (e) => toast.error(e.message),
  });

  const draft = !run.data || run.data.status === "draft";
  const cols: [string, keyof NonNullable<typeof entries.data>[number]][] = [
    ["الإجمالي", "gross_salary"], ["إضافي", "overtime_earnings"], ["غياب", "absence_deductions"], ["تأخير", "late_deductions"],
    ["سلف", "advance_deduction"], ["تأمينات 11%", "social_insurance_emp"], ["ضريبة", "income_tax"], ["الشهداء", "martyrs_fund"], ["الطوارئ", "emergency_fund"], ["الصافي", "net_salary"],
  ];

  const keep = employeeRowFilter(emps ?? [], filters);
  const shownEntries = (entries.data ?? []).filter((r) => keep(r.user_id));

  return (
    <>
      <PageHeader
        title="مسير الرواتب"
        subtitle={`فترة المسير من ${start} إلى ${end} — الراتب بالحضور: يوم بلا تسجيل = يوم غير مدفوع (الراتب ÷ 30). الاعتماد النهائي يقفل حضور الفترة.`}
        pay
        action={
          <div className="flex items-center gap-2">
            <Input type="month" value={ym} onChange={(e) => setYm(e.target.value)} className="w-40" aria-label="شهر المسير" />
            {me?.isHr && (
              <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={startDay} onChange={(e) => saveCycle.mutate(Number(e.target.value))} aria-label="دورة الرواتب" title="دورة الرواتب">
                <option value={1}>دورة: الشهر الميلادي</option>
                {[20, 21, 22, 23, 24, 25, 26, 27, 28].map((d) => <option key={d} value={d}>دورة: من {d} إلى {d - 1}</option>)}
              </select>
            )}
            {draft && <Button onClick={() => generate.mutate()} disabled={generate.isPending}><Play className="h-4 w-4" /> توليد</Button>}
            {run.data?.status === "draft" && (entries.data?.length ?? 0) > 0 && (
              <Button variant="outline" onClick={() => finalize.mutate()} disabled={finalize.isPending}><Lock className="h-4 w-4" /> اعتماد نهائي</Button>
            )}
          </div>
        }
      />
      {run.data && (
        <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
          <StatusBadge status={run.data.status} />
          <span>إجمالي: <SecretPayField value={run.data.total_gross} /></span>
          <span>صافي: <SecretPayField value={run.data.total_net} /></span>
        </div>
      )}
      <ReportFiltersBar filters={filters} onChange={setFilters} resultCount={shownEntries.length} totalCount={entries.data?.length ?? 0} />
      <Card className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr><th className="px-3 py-3 text-start font-medium">الموظف</th>{cols.map(([l]) => <th key={l} className="px-3 py-3 text-start font-medium">{l}</th>)}<th /></tr>
          </thead>
          <tbody className="divide-y">
            {shownEntries.map((r) => (
              <tr key={r.id} className="hover:bg-muted/40">
                <td className="px-3 py-2 font-medium">{nameOf(r.user_id)}</td>
                {cols.map(([l, k]) => <td key={l} className={`px-3 py-2 ${k === "net_salary" ? "font-semibold text-primary" : ""}`}><SecretPayField value={r[k] as number} suffix="" /></td>)}
                <td className="px-2"><Link to="/payslip/$id" params={{ id: r.id }} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><FileText className="h-3 w-3" /> قسيمة</Link></td>
              </tr>
            ))}
            {!shownEntries.length && <tr><td colSpan={cols.length + 2} className="px-4 py-10 text-center text-muted-foreground">{entries.data?.length ? "لا توجد نتائج مطابقة للفلاتر." : "لم يُولَّد مسير لهذا الشهر بعد."}</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
