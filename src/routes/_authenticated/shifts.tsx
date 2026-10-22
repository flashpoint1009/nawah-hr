import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { EntityTable } from "@/components/hr/EntityTable";

const t = (v: unknown) => (v ? String(v).slice(0, 5) : "—");

export const Route = createFileRoute("/_authenticated/shifts")({
  staticData: { sitemap: false },
  head: () => pageHead("الورديات | نواة", "نواة — الورديات لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: () => (
    <EntityTable
      table="hr_shifts"
      title="الورديات"
      subtitle="مواعيد العمل وفترات السماح ومواعيد رمضان"
      fields={[
        { key: "name", label: "الاسم", required: true },
        { key: "start_time", label: "البداية", type: "time", required: true, render: (r) => <span dir="ltr">{t(r["start_time"])}</span> },
        { key: "end_time", label: "النهاية", type: "time", required: true, render: (r) => <span dir="ltr">{t(r["end_time"])}</span> },
        { key: "grace_minutes", label: "السماح (دقيقة)", type: "number" },
        { key: "overtime_cap_time", label: "حد الإضافي", type: "time", render: (r) => <span dir="ltr">{t(r["overtime_cap_time"])}</span> },
        { key: "ramadan_start_time", label: "بداية رمضان", type: "time", hideInTable: true },
        { key: "ramadan_end_time", label: "نهاية رمضان", type: "time", hideInTable: true },
        { key: "is_overnight", label: "وردية ليلية", type: "checkbox" },
      ]}
    />
  ),
});
