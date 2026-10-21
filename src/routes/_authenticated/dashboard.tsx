import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/hr/AppShell";
import { useMe } from "@/hooks/use-me";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "لوحة التحكم | نيلكو" }] }),
  component: Dashboard,
});

function useCount(table: "profiles" | "hr_departments" | "hr_shifts" | "hr_sites") {
  return useQuery({
    queryKey: ["count", table],
    queryFn: async () => {
      const { count } = await supabase.from(table).select("id", { count: "exact", head: true });
      return count ?? 0;
    },
  });
}

function Dashboard() {
  const { data: me } = useMe();
  const stats = [
    { label: "الموظفون", q: useCount("profiles") },
    { label: "الأقسام", q: useCount("hr_departments") },
    { label: "الورديات", q: useCount("hr_shifts") },
    { label: "المواقع", q: useCount("hr_sites") },
  ];
  const today = new Date().toISOString().slice(0, 10);
  const holidays = egyptHolidaysFor(new Date().getFullYear())
    .filter((h) => h.holiday_date >= today)
    .slice(0, 5);

  return (
    <>
      <PageHeader title={`أهلاً، ${me?.profile?.full_name ?? ""}`} subtitle={me?.isHr ? "صلاحيات الموارد البشرية مفعّلة" : "حسابك كموظف"} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border bg-card p-5 shadow-card">
            <div className="text-sm text-muted-foreground">{s.label}</div>
            <div className="num mt-2 font-display text-3xl font-bold text-primary">{s.q.data ?? "—"}</div>
          </div>
        ))}
      </div>
      <div className="mt-8 rounded-lg border bg-card p-5 shadow-card">
        <h2 className="font-semibold">العطلات الرسمية القادمة</h2>
        <ul className="mt-4 divide-y">
          {holidays.map((h) => (
            <li key={h.holiday_date + h.name} className="flex justify-between py-2 text-sm">
              <span>{h.name}</span>
              <span className="num text-muted-foreground" dir="ltr">{h.holiday_date}</span>
            </li>
          ))}
          {holidays.length === 0 && <li className="py-2 text-sm text-muted-foreground">لا توجد عطلات متبقية هذا العام.</li>}
        </ul>
      </div>
    </>
  );
}
