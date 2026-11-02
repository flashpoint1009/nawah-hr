import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, BellRing, CalendarDays, CheckCheck, Clock3, Fingerprint, HandCoins, Inbox, Plane, RefreshCw, Search, ShieldCheck, Sun, UserPlus, UserX, Users, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { PayLockToggle, SecretPayField } from "@/components/hr/PayLock";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { useEmployees, todayCairo } from "@/hooks/use-hr-data";
import { egyptHolidaysFor } from "@/lib/egypt-holidays";
import { liveBoard, matchesSearch } from "@/lib/attendance-report";
import { WorkspacePillars } from "@/components/hr/WorkspaceNav";
import { SetupChecklist } from "@/components/hr/SetupChecklist";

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
  const number = (value: number) => value.toLocaleString("ar-EG");
  const dateLabel = new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Cairo" }).format(new Date(`${today}T12:00:00Z`));

  const boardCards = [
    { label: "في الموعد", value: board.onTime, tone: "text-success", fill: "bg-success", icon: CheckCheck },
    { label: "متأخر", value: board.late, tone: "text-gold", fill: "bg-gold", icon: Clock3 },
    { label: "غائب", value: board.absent, tone: "text-destructive", fill: "bg-destructive", icon: UserX },
    { label: "لم يسجل بعد", value: board.notRecorded, tone: "text-muted-foreground", fill: "bg-muted-foreground/40", icon: Fingerprint },
    { label: "إجازة / مأمورية", value: board.leave + board.mission, tone: "text-primary", fill: "bg-primary", icon: Plane },
    { label: "عطلة / راحة", value: board.holiday, tone: "text-muted-foreground", fill: "bg-border", icon: Sun },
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
    <div className="operations-dashboard space-y-7">
      {me?.isHr && <SetupChecklist />}
      <header className="space-y-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary"><span className="h-1.5 w-5 rounded-full bg-primary" />مركز القيادة</div>
            <h1 className="text-2xl font-bold leading-relaxed">أهلاً، <span className="font-medium">{me?.profile?.full_name ?? "…"}</span></h1>
            <p className="mt-1 text-sm text-muted-foreground">نظرة على يوم العمل</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><CalendarDays className="h-4 w-4 text-primary" />{dateLabel}</span>
            <Button variant="outline" size="icon" aria-label="تحديث لوحة العمليات" title="تحديث لوحة العمليات" onClick={() => void kpis.refetch()} disabled={kpis.isFetching}><RefreshCw className={kpis.isFetching ? "animate-spin" : ""} /></Button>
          </div>
        </div>
        <div className="relative max-w-xl">
          <Search className="absolute start-4 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="البحث عن موظف" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود أو الهاتف أو البريد…" className="h-11 rounded-lg bg-card ps-11 shadow-none" />
          {q.trim() && <Card className="absolute z-20 mt-2 w-full divide-y rounded-lg p-1">
            {results.map((e) => <Link key={e.id} to="/employees/$id" params={{ id: e.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-muted" onClick={() => setQ("")}><span className="truncate font-medium">{e.full_name}</span><span className="num text-xs text-muted-foreground" dir="ltr">{e.employee_code}</span></Link>)}
            {!results.length && <p className="p-4 text-sm text-muted-foreground">لا يوجد موظف مطابق للبحث.</p>}
          </Card>}
        </div>
      </header>

      <WorkspacePillars />
      <section aria-label="ملخص العمليات" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="الموظفون" icon={Users} tile="bg-tint-teal text-primary" spark="stroke-primary" value={emps ? number(board.total) : "—"} hint="موظفون نشطون" />
        <Kpi label="الحاضرون اليوم" icon={CheckCheck} tile="bg-tint-teal text-success" spark="stroke-success" value={kpis.data && emps ? number(board.onTime + board.late) : "—"} hint={`${number(board.late)} متأخر`} delay={60} />
        <Card className="lift rise-in min-w-0 p-5 [animation-delay:120ms]">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-sm font-medium text-muted-foreground">ميزانية الرواتب</h2><div className="operations-budget mt-3 min-h-9 font-display text-2xl font-bold text-foreground"><SecretPayField value={budget} /></div></div><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-tint-ink text-foreground"><Wallet className="h-5 w-5" /></span></div>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" />الأساسي + غير الخاضع</span><PayLockToggle /></div>
        </Card>
        <Link to="/inbox" className="block"><Kpi label="طلبات معلّقة" icon={Inbox} tile="bg-tint-coral text-gold" spark="stroke-gold" value={kpis.data ? number(kpis.data.pending) : "—"} hint="افتح صندوق الطلبات" delay={180} /></Link>
      </section>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
        <section aria-labelledby="attendance-heading" className="min-w-0">
          <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><h2 id="attendance-heading" className="flex items-center gap-2 text-base font-semibold"><Fingerprint className="h-5 w-5 text-primary" />حضور اليوم</h2><Button asChild variant="link" size="sm" className="px-0"><Link to="/attendance">التفاصيل<ArrowLeft /></Link></Button></div>
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="grid grid-cols-2 sm:grid-cols-3">
              {boardCards.map(c => <div key={c.label} className="border-b p-5 even:border-s sm:[&:nth-child(3n+2)]:border-x sm:even:border-s-0"><div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{c.label}</span><c.icon className={`h-4 w-4 shrink-0 ${c.tone}`} /></div><div className={`mt-3 font-display text-3xl font-semibold num ${c.tone}`}>{kpis.data && emps ? number(c.value) : "—"}</div></div>)}
            </div>
            <div className="p-5"><div className="mb-3 flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">توزيع حالات الحضور</span><span className="num">{number(board.total)} موظفًا</span></div><div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">{boardCards.map(c => <span key={c.label} className={`h-full ${c.fill}`} style={{ width: `${board.total ? c.value / board.total * 100 : 0}%` }} />)}</div></div>
          </div>
          {board.noShift > 0 && <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-s-2 border-gold bg-gold-soft/60 p-4"><AlertTriangle className="mt-0.5 h-4 w-4 text-accent-foreground" /><div className="min-w-0"><p className="text-sm font-medium"><span className="num">{number(board.noShift)}</span> موظفًا بلا وردية مسندة</p><Button asChild variant="link" className="mt-1 h-auto max-w-full whitespace-normal justify-start p-0 text-xs text-accent-foreground"><Link to="/settings" search={{ tab: "attendance" }}>مراجعة الوردية الافتراضية في الإعدادات<ArrowLeft /></Link></Button></div></div>}
        </section>
        <section aria-labelledby="actions-heading" className="min-w-0">
          <h2 id="actions-heading" className="mb-4 pt-1.5 text-base font-semibold">إجراءات سريعة</h2>
          <div className="divide-y border-y">{actions.map(a => <Button asChild key={a.to} variant="ghost" className="group h-auto w-full justify-start rounded-none px-1 py-3.5 hover:bg-secondary"><Link to={a.to}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-card text-primary"><a.icon /></span><span className="min-w-0 flex-1 text-start text-sm">{a.label}</span><ArrowLeft className="text-muted-foreground transition-transform group-hover:-translate-x-1 motion-reduce:transform-none" /></Link></Button>)}</div>
        </section>
      </div>

      <div className="grid gap-7 border-t pt-6 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
        <section aria-labelledby="alerts-heading" className="min-w-0">
          <div className="flex items-center gap-2"><BellRing className="h-4 w-4 text-gold" /><h2 id="alerts-heading" className="text-base font-semibold">آخر التنبيهات</h2><span className="ms-auto rounded-md bg-muted px-2 py-1 text-xs num text-muted-foreground">{kpis.data ? number(kpis.data.notifications.length) : "—"}</span></div>
          <ul className="mt-4 divide-y text-sm">{kpis.data?.notifications.map(n => <li key={n.id} className="flex items-start gap-3 py-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" /><div className="min-w-0">{n.ref_user_id ? <Link to="/employees/$id" params={{ id: n.ref_user_id }} className="font-medium hover:text-primary">{n.title}</Link> : <span className="font-medium">{n.title}</span>}{n.body && <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{n.body}</p>}</div></li>)}</ul>
          {kpis.isPending ? <p className="py-8 text-sm text-muted-foreground">جارٍ تحميل التنبيهات…</p> : !kpis.data?.notifications.length && <div className="flex min-h-28 items-center gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-primary"><CheckCheck className="h-5 w-5" /></span><div><p className="text-sm font-medium">لا توجد تنبيهات غير مقروءة</p><p className="mt-1 text-xs text-muted-foreground">{dateLabel}</p></div></div>}
        </section>
        <section aria-labelledby="holidays-heading" className="min-w-0">
          <h2 id="holidays-heading" className="flex items-center gap-2 text-base font-semibold"><CalendarDays className="h-4 w-4 text-primary" />العطلات الرسمية القادمة</h2>
          <ul className="mt-4 divide-y text-sm">{holidays.map(h => <li key={h.holiday_date + h.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"><span className="min-w-0 font-medium">{h.name}</span><time className="num text-xs text-muted-foreground" dateTime={h.holiday_date} dir="ltr">{h.holiday_date}</time></li>)}</ul>
          {!holidays.length && <div className="flex min-h-28 items-center gap-3 text-muted-foreground"><CalendarDays className="h-8 w-8 shrink-0 opacity-40" /><p className="text-sm">لا توجد عطلات قادمة ضمن قائمة هذا العام.</p></div>}
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, icon: Icon, tile, spark, value, hint, delay = 0 }: { label: string; icon: typeof Users; tile: string; spark: string; value: string; hint: string; delay?: number }) {
  return (
    <Card className="lift rise-in relative h-full min-w-0 overflow-hidden p-5">
      <div style={{ animationDelay: `${delay}ms` }} className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="text-sm font-medium text-muted-foreground">{label}</h2><div className="num mt-3 font-display text-4xl font-bold">{value}</div></div>
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tile}`}><Icon className="h-5 w-5" /></span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="text-xs text-muted-foreground">{hint}</span>
        {/* decorative trend line only — not data */}
        <svg viewBox="0 0 100 30" className="h-8 w-24" aria-hidden><path d="M0 24 C12 24 16 14 28 16 S44 26 56 18 S72 4 82 12 S94 20 100 14" fill="none" strokeWidth="2.5" strokeLinecap="round" className={spark} /></svg>
      </div>
    </Card>
  );
}
