import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useEmployees, useNameOf } from "@/hooks/use-hr-data";
import { filterSelectCls, ReportFiltersBar, useReportFilters } from "@/components/hr/ReportFilters";
import { employeeRowFilter } from "@/lib/report-filters";
import { buildInstallments } from "@/lib/payroll-engine";
import { advanceSummary } from "@/lib/hr-workspace";
import { todayCairo } from "@/hooks/use-hr-data";
import { OpeningAdvancesImport } from "@/components/hr/OpeningAdvancesImport";

export const Route = createFileRoute("/_authenticated/advances")({
  staticData: { sitemap: false },
  head: () => pageHead("السلف والأقساط | نواة", "نواة — السلف والأقساط لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Advances,
});

function Advances() {
  const { data: me } = useMe();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const { data: emps } = useEmployees();
  const { filters, setFilters } = useReportFilters();
  const [statusFilter, setStatusFilter] = useState("");
  const [firstMonth, setFirstMonth] = useState(() => {
    const d = new Date(); d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 7);
  });

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["advances"],
    queryFn: async () => {
      const [a, i] = await Promise.all([
        supabase.from("hr_advances").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_advance_installments").select("*").order("installment_no"),
      ]);
      if (a.error) throw a.error;
      if (i.error) throw i.error;
      return { advances: a.data ?? [], inst: i.data ?? [] };
    },
  });

  const disburse = useMutation({
    mutationFn: async (adv: { id: string; total_amount: number; installments_count: number }) => {
      const rows = buildInstallments(Number(adv.total_amount), adv.installments_count, firstMonth + "-01").map((r) => ({ ...r, advance_id: adv.id }));
      const { error } = await supabase.from("hr_advance_installments").insert(rows);
      if (error) throw error;
      const { error: e2 } = await supabase.from("hr_advances").update({ status: "disbursed", disbursed_at: new Date().toISOString().slice(0, 10) }).eq("id", adv.id);
      if (e2) throw e2;
    },
    onSuccess: () => { toast.success("تم الصرف وإنشاء جدول الأقساط"); qc.invalidateQueries({ queryKey: ["advances"] }); },
    onError: (e) => toast.error(e.message),
  });

  const keep = employeeRowFilter(emps ?? [], filters);
  const shown = (data?.advances ?? []).filter((a) => keep(a.user_id) && (!statusFilter || a.status === statusFilter));
  const summary = advanceSummary(shown, data?.inst ?? [], todayCairo().slice(0, 7));

  return (
    <>
      <PageHeader
        title="السلف والأقساط"
        pay
        action={me?.isHr && <div className="flex flex-wrap items-center gap-2 text-sm">{!me.isMaster && <OpeningAdvancesImport />}أول قسط <Input type="month" className="w-40" value={firstMonth} onChange={(e) => setFirstMonth(e.target.value)} /></div>}
      />
      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        extraCount={statusFilter ? 1 : 0}
        onReset={() => setStatusFilter("")}
        resultCount={shown.length}
        totalCount={data?.advances.length ?? 0}
        extra={
          <select className={filterSelectCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="حالة السلفة">
            <option value="">كل الحالات</option>
            <option value="pending">قيد المراجعة</option>
            <option value="approved">معتمدة</option>
            <option value="disbursed">مصروفة</option>
            <option value="settled">مسددة</option>
            <option value="rejected">مرفوضة</option>
          </select>
        }
      />
      {isError && <p role="alert" className="mb-4 text-sm text-destructive">تعذر تحميل السلف. <Button variant="link" onClick={() => refetch()}>إعادة المحاولة</Button></p>}
      <section aria-label="ملخص السلف" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border bg-tint-coral p-4"><h2 className="text-xs text-accent-foreground">بانتظار الاعتماد</h2><p className="num mt-2 text-2xl font-bold">{isPending || isError ? "—" : summary.pending.toLocaleString("ar-EG")}</p></div>
        {[{ label: "أقساط مخصومة", value: summary.deducted }, { label: "رصيد أقساط مستحق", value: summary.remaining }, { label: "المستحق هذا الشهر", value: summary.due }].map(s => <div key={s.label} className="min-w-0 rounded-lg border bg-card p-4"><h2 className="text-xs text-muted-foreground">{s.label}</h2><div className="mt-2 break-words text-xl font-bold text-primary">{isPending || isError ? "—" : <SecretPayField value={s.value} />}</div></div>)}
      </section>
      <div className="space-y-3">
        {shown.map((a) => {
          const inst = (data?.inst ?? []).filter((i) => i.advance_id === a.id);
          const paid = inst.filter((i) => i.status === "deducted").reduce((s, i) => s + Number(i.amount), 0);
          return (
            <Card key={a.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{nameOf(a.user_id)}</span>
                  <StatusBadge status={a.status} />
                  <span className="text-sm"><SecretPayField value={a.total_amount} /> · {a.installments_count} أقساط</span>
                  {inst.length > 0 && <span className="text-xs text-muted-foreground">المسدد: <SecretPayField value={paid} /></span>}
                </div>
                <div className="flex gap-2">
                  {me?.isHr && a.status === "approved" && <Button size="sm" onClick={() => disburse.mutate(a)}>صرف وجدولة</Button>}
                  {inst.length > 0 && <Button size="sm" variant="outline" onClick={() => setOpen(open === a.id ? null : a.id)}>جدول الأقساط</Button>}
                </div>
              </div>
              {open === a.id && (
                <table className="mt-3 w-full text-sm">
                  <thead className="text-muted-foreground"><tr><th className="py-1 text-start">#</th><th className="text-start">الشهر</th><th className="text-start">القيمة</th><th className="text-start">الحالة</th></tr></thead>
                  <tbody className="divide-y">
                    {inst.map((i) => (
                      <tr key={i.id}><td className="num py-1">{i.installment_no}</td><td dir="ltr" className="text-start">{i.due_month.slice(0, 7)}</td><td><SecretPayField value={i.amount} /></td><td>{i.status === "deducted" ? "مخصوم" : i.status === "waived" ? "معفى" : "مستحق"}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          );
        })}
        {shown.length === 0 && <p className="text-sm text-muted-foreground">{data?.advances.length ? "لا توجد نتائج مطابقة للفلاتر." : "لا توجد سلف."}</p>}
      </div>
    </>
  );
}
