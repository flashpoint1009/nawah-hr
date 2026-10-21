import { createFileRoute } from "@tanstack/react-router";
import { EntityTable } from "@/components/hr/EntityTable";

export const Route = createFileRoute("/_authenticated/sites")({
  head: () => ({ meta: [{ title: "المواقع | نيلكو" }] }),
  component: () => (
    <EntityTable
      table="hr_sites"
      title="المواقع"
      subtitle="المصانع والمقرات ونطاق تسجيل الحضور الجغرافي"
      fields={[
        { key: "name", label: "الاسم", required: true },
        { key: "code", label: "الكود", required: true },
        { key: "latitude", label: "خط العرض", type: "number" },
        { key: "longitude", label: "خط الطول", type: "number" },
        { key: "radius_meters", label: "نصف القطر (متر)", type: "number" },
      ]}
    />
  ),
});
