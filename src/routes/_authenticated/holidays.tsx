import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";

export const Route = createFileRoute("/_authenticated/holidays")({
  staticData: { sitemap: false },
  head: () => pageHead("العطلات الرسمية | نواة", "نواة — العطلات الرسمية لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Holidays,
});

function Holidays() {
  const [year, setYear] = useState(new Date().getFullYear());
  const list = egyptHolidaysFor(year);
  return (
    <>
      <PageHeader
        title="تقويم العطلات الرسمية"
        subtitle="العطلات التي تقع وسط الأسبوع تُرحَّل تلقائياً ليوم الخميس وفق قرار مجلس الوزراء"
        action={<div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => setYear(year - 1)}>→</Button><span className="num font-semibold">{year}</span><Button variant="outline" size="sm" onClick={() => setYear(year + 1)}>←</Button></div>}
      />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground"><tr>{["العطلة", "التاريخ الرسمي", "يوم الإجازة الفعلي"].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">
            {list.map((h) => (
              <tr key={h.official + h.name}>
                <td className="px-4 py-2">{h.name}</td>
                <td className="num px-4 py-2" dir="ltr">{h.official}</td>
                <td className={`num px-4 py-2 ${h.holiday_date !== h.official ? "font-semibold text-primary" : ""}`} dir="ltr">{h.holiday_date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
