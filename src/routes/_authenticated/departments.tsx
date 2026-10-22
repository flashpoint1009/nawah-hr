import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EntityTable } from "@/components/hr/EntityTable";

export const Route = createFileRoute("/_authenticated/departments")({
  staticData: { sitemap: false },
  head: () => pageHead("الأقسام | نواة", "نواة — الأقسام لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Departments,
});

function Departments() {
  const { data: depts } = useQuery({
    queryKey: ["hr_departments"],
    queryFn: async () => (await supabase.from("hr_departments").select("*").order("created_at")).data ?? [],
  });
  const nameOf = (id: unknown) => depts?.find((d) => d.id === id)?.name ?? "—";
  return (
    <EntityTable
      table="hr_departments"
      title="الأقسام"
      subtitle="هيكل هرمي — يمنع النظام أي تكرار دائري بين الأقسام"
      fields={[
        { key: "name", label: "الاسم", required: true },
        { key: "code", label: "الكود" },
        {
          key: "parent_id",
          label: "القسم الأب",
          type: "select",
          options: (depts ?? []).map((d) => ({ value: d.id, label: d.name })),
          render: (r) => nameOf(r["parent_id"]),
        },
      ]}
    />
  );
}
