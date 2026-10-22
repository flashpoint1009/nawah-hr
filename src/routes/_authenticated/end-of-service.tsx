import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEmployees } from "@/hooks/use-hr-data";
import { calculateEndOfServiceEgypt } from "@/lib/egypt-statutory";

export const Route = createFileRoute("/_authenticated/end-of-service")({
  staticData: { sitemap: false },
  head: () => pageHead("مكافأة نهاية الخدمة | نواة", "نواة — مكافأة نهاية الخدمة لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Eos,
});

function Eos() {
  const { data: emps } = useEmployees();
  const [empId, setEmpId] = useState("");
  const [until, setUntil] = useState(new Date().toISOString().slice(0, 10));
  const [manual, setManual] = useState<{ years: string; salary: string }>({ years: "", salary: "" });
  const e = emps?.find((x) => x.id === empId);
  const years = e ? Math.max(0, (Date.parse(until) - Date.parse(e.hire_date)) / (365.25 * 86400000)) : Number(manual.years || 0);
  const salary = e ? Number(e.base_salary) + Number(e.non_taxable_salary) : Number(manual.salary || 0);
  const total = calculateEndOfServiceEgypt(years, salary);

  return (
    <>
      <PageHeader title="مكافأة نهاية الخدمة" subtitle="نصف شهر عن كل سنة من الخمس الأولى، وشهر كامل عن كل سنة بعدها" pay />
      <Card className="grid max-w-2xl gap-4 p-5 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label>الموظف (أو اتركه فارغاً للحساب اليدوي)</Label>
          <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={empId} onChange={(ev) => setEmpId(ev.target.value)}>
            <option value="">— حساب يدوي —</option>
            {emps?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
          </select>
        </div>
        {e ? (
          <div className="space-y-1.5"><Label>تاريخ نهاية الخدمة</Label><Input type="date" value={until} onChange={(ev) => setUntil(ev.target.value)} /></div>
        ) : (
          <>
            <div className="space-y-1.5"><Label>سنوات الخدمة</Label><Input type="number" step="0.01" value={manual.years} onChange={(ev) => setManual({ ...manual, years: ev.target.value })} /></div>
            <div className="space-y-1.5"><Label>آخر أجر شامل</Label><Input type="number" value={manual.salary} onChange={(ev) => setManual({ ...manual, salary: ev.target.value })} /></div>
          </>
        )}
        <div className="rounded-md bg-muted p-4 sm:col-span-2">
          <div className="text-sm text-muted-foreground">سنوات الخدمة: <span className="num">{years.toFixed(2)}</span> · الأجر: <SecretPayField value={salary} /></div>
          <div className="mt-2 font-display text-3xl font-bold text-primary"><SecretPayField value={total} /></div>
        </div>
      </Card>
    </>
  );
}
