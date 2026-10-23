import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { useEmployees } from "@/hooks/use-hr-data";

export const Route = createFileRoute("/_authenticated/payslip/$id")({
  staticData: { sitemap: false },
  head: () => pageHead("قسيمة راتب | نواة", "نواة — قسيمة راتب لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Payslip,
});

function Payslip() {
  const { id } = Route.useParams();
  const { data: emps } = useEmployees();
  const { data } = useQuery({
    queryKey: ["payslip", id],
    queryFn: async () => {
      const { data: e } = await supabase.from("payroll_entries").select("*").eq("id", id).single();
      const { data: r } = e ? await supabase.from("payroll_runs").select("*").eq("id", e.payroll_run_id).maybeSingle() : { data: null };
      return { e, r };
    },
  });
  const e = data?.e;
  if (!e) return <p className="text-muted-foreground">جارٍ التحميل…</p>;
  const emp = emps?.find((x) => x.id === e.user_id);
  const earn: [string, number][] = [["الراتب الأساسي", Number(e.base_salary)], ["غير خاضع للضريبة", Number(e.non_taxable_salary)], ["العمل الإضافي", Number(e.overtime_earnings)], ["بدلات ومكافآت", Number(e.bonuses ?? 0)]];
  const ded: [string, number][] = [
    ["الغياب", Number(e.absence_deductions)], ["الجزاءات", Number(e.penalty_deductions ?? 0)], ["التأخير", Number(e.late_deductions)], ["قسط السلفة", Number(e.advance_deduction)],
    ["التأمينات الاجتماعية (11%)", Number(e.social_insurance_emp)], ["ضريبة كسب العمل", Number(e.income_tax)],
    ["التأمين الطبي", Number(e.medical_insurance ?? 0)], ["خصومات أخرى", Number(e.other_deductions ?? 0)],
  ];
  const block = (title: string, rows: [string, number][]) => (
    <div>
      <h3 className="mb-2 border-b pb-1 font-semibold">{title}</h3>
      <dl className="space-y-1 text-sm">{rows.map(([l, v]) => <div key={l} className="flex justify-between"><dt>{l}</dt><dd><SecretPayField value={v} /></dd></div>)}</dl>
    </div>
  );
  return (
    <>
      <PageHeader title="قسيمة راتب معتمدة" pay action={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة</Button>} />
      <Card className="mx-auto max-w-2xl p-8 print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b-2 border-gold pb-4">
          <div>
            <div className="font-display text-xl font-bold text-primary">نواة</div>
            <div className="text-xs text-muted-foreground">قسيمة راتب — {data?.r?.period_start?.slice(0, 7)}</div>
          </div>
          <div className="text-left text-sm">
            <div className="font-semibold">{emp?.full_name}</div>
            <div className="text-xs text-muted-foreground" dir="ltr">{emp?.employee_code}</div>
            <div className="text-xs text-muted-foreground">{emp?.job_title}</div>
          </div>
        </div>
        <div className="mt-6 grid gap-8 sm:grid-cols-2">
          {block("المستحقات", earn)}
          {block("الاستقطاعات", ded)}
        </div>
        <div className="mt-8 flex items-center justify-between rounded-md bg-primary px-5 py-4 text-primary-foreground">
          <span className="font-semibold">صافي المستحق</span>
          <span className="font-display text-2xl font-bold text-gold"><SecretPayField value={e.net_salary} /></span>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs text-muted-foreground">
          <div className="border-t pt-2">توقيع الموارد البشرية</div>
          <div className="border-t pt-2">توقيع الموظف</div>
        </div>
      </Card>
    </>
  );
}
