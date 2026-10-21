import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fingerprint, HandCoins, Inbox, UserPlus, Wallet, BellRing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { useMe } from "@/hooks/use-me";
import { useEmployees, todayCairo } from "@/hooks/use-hr-data";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "مركز القيادة | نيلكو" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const today = todayCairo();

  const kpis = useQuery({
    queryKey: ["kpis", today],
    queryFn: async () => {
      const [att, lv, rq, adv, clr, notif] = await Promise.all([
        supabase.from("hr_attendance").select("status").eq("date", today),
        supabase.from("hr_leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_advances").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_clearance_requests").select("id", { count: "exact", head: true }).eq("status", "in_progress"),
        supabase.from("hr_notifications").select("*").eq("is_read", false).order("created_at", { ascending: false }).limit(5),
      ]);
      const present = (att.data ?? []).filter((a) => a.status === "present" || a.status === "late" || a.status === "mission").length;
      return {
        present,
        pending: (lv.count ?? 0) + (rq.count ?? 0) + (adv.count ?? 0) + (clr.count ?? 0),
        notifications: notif.data ?? [],
      };
    },
  });

  const active = (emps ?? []).filter((e) => e.is_active && !e.hr_hidden);
  const budget = active.reduce((s, e) => s + Number(e.base_salary) + Number(e.non_taxable_salary), 0);
  const pct = active.length ? Math.round(((kpis.data?.present ?? 0) / active.length) * 100) : 0;
  const holidays = egyptHolidaysFor(new Date().getFullYear()).filter((h) => h.holiday_date >= today).slice(0, 4);

  const cards = [
    { label: "عدد الموظفين", value: <span className="num">{active.length}</span> },
    { label: "نسبة الحضور اليوم", value: <span className="num">{pct}%</span> },
    { label: "طلبات معلّقة", value: <span className="num">{kpis.data?.pending ?? "—"}</span> },
    { label: "ميزانية الرواتب الشهرية", value: <SecretPayField value={budget} /> },
  ];
  const actions = [
    { to: "/employees", label: "تعيين موظف", icon: UserPlus },
    { to: "/attendance", label: "الحضور اليومي", icon: Fingerprint },
    { to: "/inbox", label: "صندوق الطلبات", icon: Inbox },
    { to: "/advances", label: "السلف", icon: HandCoins },
    ...(me?.isHr ? [{ to: "/payroll", label: "مسير الرواتب", icon: Wallet }] : []),
  ];

  return (
    <>
      <PageHeader title={`أهلاً، ${me?.profile?.full_name ?? ""}`} subtitle="مركز القيادة التنفيذي" pay />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-5">
            <div className="text-sm text-muted-foreground">{c.label}</div>
            <div className="mt-2 font-display text-3xl font-bold text-primary">{c.value}</div>
          </Card>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-medium hover:border-gold hover:text-primary">
            <a.icon className="h-4 w-4 text-gold" /> {a.label}
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-gold" /> تنبيهات</h2>
          <ul className="mt-3 divide-y text-sm">
            {kpis.data?.notifications.map((n) => (
              <li key={n.id} className="py-2">
                {n.ref_user_id ? (
                  <Link to="/employees/$id" params={{ id: n.ref_user_id }} className="font-medium hover:text-primary">{n.title}</Link>
                ) : (
                  <span className="font-medium">{n.title}</span>
                )}
                {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
              </li>
            ))}
            {kpis.data?.notifications.length === 0 && <li className="py-2 text-muted-foreground">لا توجد تنبيهات.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">العطلات الرسمية القادمة</h2>
          <ul className="mt-3 divide-y text-sm">
            {holidays.map((h) => (
              <li key={h.holiday_date + h.name} className="flex justify-between py-2">
                <span>{h.name}</span>
                <span className="num text-muted-foreground" dir="ltr">{h.holiday_date}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
