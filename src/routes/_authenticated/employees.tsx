import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/hr/AppShell";

export const Route = createFileRoute("/_authenticated/employees")({
  head: () => ({ meta: [{ title: "الموظفون | نيلكو" }] }),
  component: Employees,
});

const money = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(n);
const BASIS: Record<string, string> = { attendance: "حسب الحضور", monthly: "شهري", hourly: "بالساعة" };

function Employees() {
  const { data } = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, employee_code, full_name, job_title, hire_date, base_salary, non_taxable_salary, pay_basis, hr_file_pending, is_active, hr_departments(name)")
        .order("employee_code");
      if (error) throw error;
      return data;
    },
  });

  return (
    <>
      <PageHeader title="الموظفون" subtitle="إجمالي الراتب = الأساسي + غير الخاضع للضريبة" />
      <div className="overflow-x-auto rounded-lg border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              {["الكود", "الاسم", "الوظيفة", "القسم", "تاريخ التعيين", "أساس الصرف", "إجمالي الراتب", "الحالة"].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data?.map((e) => (
              <tr key={e.id} className="hover:bg-muted/50">
                <td className="num px-4 py-3 font-mono text-xs" dir="ltr">{e.employee_code}</td>
                <td className="px-4 py-3 font-medium">{e.full_name}</td>
                <td className="px-4 py-3">{e.job_title}</td>
                <td className="px-4 py-3">{e.hr_departments?.name ?? "—"}</td>
                <td className="num px-4 py-3" dir="ltr">{e.hire_date}</td>
                <td className="px-4 py-3">{BASIS[e.pay_basis] ?? e.pay_basis}</td>
                <td className="num px-4 py-3">{money(Number(e.base_salary) + Number(e.non_taxable_salary))} ج.م</td>
                <td className="px-4 py-3">
                  {e.hr_file_pending ? (
                    <span className="rounded bg-gold-soft px-2 py-0.5 text-xs text-accent-foreground">ملف معلّق</span>
                  ) : e.is_active ? (
                    <span className="rounded bg-secondary px-2 py-0.5 text-xs text-success">نشط</span>
                  ) : (
                    <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">غير نشط</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
