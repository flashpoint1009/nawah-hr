import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/hr/AppShell";
import { PayslipCard } from "@/components/hr/PayslipCard";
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
  return (
    <>
      <PageHeader title="قسيمة الراتب" pay action={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة</Button>} />
      <div className="mx-auto max-w-3xl">
        <PayslipCard entry={e} emp={emp} period={{ from: data?.r?.period_start ?? "", to: data?.r?.period_end ?? "" }} status={data?.r?.status} />
      </div>
    </>
  );
}
