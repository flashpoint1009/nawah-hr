import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertTriangle, BellRing, Fingerprint, HandCoins, Inbox, Search, UserPlus, Users, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useEmployees, todayCairo } from "@/hooks/use-hr-data";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";
import { liveBoard, matchesSearch } from "@/lib/attendance-report";

export const Route = createFileRoute("/_authenticated/dashboard")({
  staticData: { sitemap: false },
  head: () => pageHead("مركز القيادة | نواة", "نواة — مركز القيادة لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const today = todayCairo();
  const [q, setQ] = useState("");

  const kpis = useQuery({
    queryKey: ["kpis", today],
    queryFn: async () => {
      const [att, lv, rq, adv, clr, notif] = await Promise.all([
        supabase.from("hr_attendance").select("user_id,date,status,late_minutes,overtime_minutes").eq("date", today),
        supabase.from("hr_leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_advances").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("hr_clearance_requests").select("id", { count: "exact", head: true }).eq("status", "in_progress"),
        supabase.from("hr_notifications").select("*").eq("is_read", false).order("created_at", { ascending: false }).limit(5),
      ]);
      return {
        attendance: att.data ?? [],
        pending: (lv.count ?? 0) + (rq.count ?? 0) + (adv.count ?? 0) + (clr.count ?? 0),
        notifications: notif.data ?? [],
      };
    },
    refetchInterval: 60_000,
  });

  const active = useMemo(() => (emps ?? []).filter((e) => e.is_active && !e.hr_hidden), [emps]);
  const board = useMemo(() => liveBoard(emps ?? [], kpis.data?.attendance ?? []), [emps, kpis.data]);
  const budget = active.reduce((s, e) => s + Number(e.base_salary) + Number(e.non_taxable_salary), 0);
  const holidays = egyptHolidaysFor(new Date().getFullYear()).filter((h) => h.holiday_date >= today).slice(0, 4);
  const results = q.trim() ? active.filter((e) => matchesSearch(e, q)).slice(0, 6) : [];

  const boardCards = [
    { label: "إجمالي الموظفين", value: board.total, tone: "text-primary" },
    { label: "في الموعد", value: board.onTime, tone: "text-success" },
    { label: "متأخر", value: board.late, tone: "text-gold" },
    { label: "غائب", value: board.absent, tone: "text-destructive" },
    { label: "لم يسجل بعد", value: board.notRecorded, tone: "text-muted-foreground" },
    { label: "إجازة / مأمورية", value: board.leave + board.mission, tone: "text-primary" },
    { label: "عطلة / راحة", value: board.holiday, tone: "text-muted-foreground" },
  ];

  const actions = [
    { to: "/employees", label: "تعيين موظف", icon: UserPlus },
    { to: "/attendance", label: "الحضور اليومي", icon: Fingerprint },
    { to: "/attendance-report", label: "تقرير الحضور", icon: Users },
    { to: "/inbox", label: "صندوق الطلبات", icon: Inbox },
    { to: "/advances", label: "السلف", icon: HandCoins },
    ...(me?.isHr ? [{ to: "/payroll", label: "مسير الرواتب", icon: Wallet }] : []),
  ];

  return (
    <>
      <PageHeader title={`أهلاً، ${me?.profile?.full_name ?? ""}`} subtitle={`لوحة العمليات — ${today}`} pay />

      <div className="relative mb-6 max-w-md">
        <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو الكود أو الهاتف أو البريد…" className="ps-9" />
        {results.length > 0 && (
          <Card className="absolute z-10 mt-1 w-full divide-y p-1">
            {results.map((e) => (
              <Link key={e.id} to="/employees/$id" params={{ id: e.id }} className="flex items-center justify-between rounded px-3 py-2 text-sm hover:bg-muted" onClick={() => setQ("")}>
                <span className="font-medium">{e.full_name}</span>
                <span className="num text-xs text-muted-foreground" dir="ltr">{e.employee_code}</span>
              </Link>
            ))}
          </Card>
        )}
      </div>

      {board.noShift > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-gold bg-gold-soft px-4 py-2.5 text-sm text-accent-foreground">
          <AlertTriangle className="h-4 w-4 text-gold" />
          <span className="num font-semibold">{board.noShift}</span> موظفاً بلا وردية مسندة — راجع <Link to="/settings" search={{ tab: "attendance" }} className="font-medium underline">الوردية الافتراضية في الإعدادات</Link>.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {boardCards.map((c) => (
          <Card key={c.label} className="p-4">
            <div className="text-xs text-muted-foreground">{c.label}</div>
            <div className={`mt-1 font-display text-2xl font-bold num ${c.tone}`}>{c.value}</div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="text-sm text-muted-foreground">طلبات معلّقة</div>
          <div className="mt-2 font-display text-3xl font-bold text-primary num">{kpis.data?.pending ?? "—"}</div>
        </Card>
        <Card className="p-5 sm:col-span-2">
          <div className="text-sm text-muted-foreground">ميزانية الرواتب الشهرية</div>
          <div className="mt-2 font-display text-3xl font-bold text-primary"><SecretPayField value={budget} /></div>
        </Card>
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
