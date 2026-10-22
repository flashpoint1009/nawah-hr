import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Building2, CalendarDays, Calculator, Clock, FileText, FileUp, Inbox, LayoutDashboard, LogOut, MapPin,
  Network, Scale, ShieldCheck, Smartphone, Users, Wallet, HandCoins, GitBranch, Fingerprint,
} from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { PayLockProvider, PayLockToggle } from "./PayLock";
import logo from "@/assets/nawah-logo.png";
import { NotificationBell } from "./NotificationBell";
import { useSubscription } from "@/hooks/use-subscription";
import { routeFeature, FEATURE_LABELS, canReceivePlanNotification } from "@/lib/subscription-rules";

type NavItem = { to: string; label: string; icon: typeof Users; hr?: boolean; admin?: boolean };
const MOBILE_TABS: NavItem[] = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { to: "/inbox", label: "الطلبات", icon: Inbox },
  { to: "/attendance", label: "الحضور", icon: Fingerprint },
  { to: "/m", label: "بوابة الهاتف", icon: Smartphone },
  { to: "/payroll", label: "الرواتب", icon: Wallet, hr: true },
];
const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "الرئيسية",
    items: [
      { to: "/dashboard", label: "مركز القيادة", icon: LayoutDashboard },
      { to: "/m", label: "بوابة الهاتف", icon: Smartphone },
    ],
  },
  { title: "الطلبات والموافقات", items: [{ to: "/inbox", label: "صندوق الطلبات", icon: Inbox }] },
  {
    title: "الحضور والانصراف",
    items: [
      { to: "/attendance", label: "الحضور اليومي", icon: Fingerprint },
      { to: "/attendance-report", label: "التقرير الشهري", icon: CalendarDays },
      { to: "/attendance-import", label: "استيراد البصمة", icon: FileUp, hr: true },
      { to: "/shifts", label: "الورديات ورمضان", icon: Clock },
    ],
  },
  {
    title: "الموظفون",
    items: [
      { to: "/employees", label: "دليل الموظفين", icon: Users },
      { to: "/departments", label: "الأقسام", icon: Building2 },
      { to: "/org-chart", label: "الهيكل التنظيمي", icon: Network },
      { to: "/reporting-lines", label: "من يدير من", icon: GitBranch },
    ],
  },
  {
    title: "الرواتب والمستحقات",
    items: [
      { to: "/payroll", label: "مسير الرواتب", icon: Wallet, hr: true },
      { to: "/pay-plans", label: "خطط الأجور", icon: FileText, hr: true },
      { to: "/advances", label: "السلف والأقساط", icon: HandCoins },
      { to: "/end-of-service", label: "مكافأة نهاية الخدمة", icon: Calculator },
    ],
  },
  {
    title: "الإعدادات والسياسات",
    items: [
      { to: "/sites", label: "المواقع والنطاق الجغرافي", icon: MapPin },
      { to: "/statutory", label: "الشرائح القانونية", icon: Scale },
      { to: "/devices", label: "الأجهزة", icon: Smartphone, hr: true },
      { to: "/holidays", label: "العطلات الرسمية", icon: CalendarDays },
      { to: "/hr-permissions", label: "صلاحيات الموارد", icon: ShieldCheck, hr: true },
      { to: "/companies", label: "الشركات وطلبات الديمو", icon: Building2, admin: true },
    ],
  },
];

export function AppShell() {
  const { data: me } = useMe();
  const subscription = useSubscription();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const requiredFeature = routeFeature(path);
  const allowedPath = (path: string) => { const feature = routeFeature(path); return !feature || subscription.has(feature); };
  const navigate = useNavigate();
  const isPortal = useRouterState({ select: (s) => s.location.pathname === "/m" });
  const visible = SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => (!i.hr || me?.isHr) && (!i.admin || me?.roles.includes("admin")) && allowedPath(i.to)) })).filter((s) => s.items.length);

  return (
    <PayLockProvider>
      {canReceivePlanNotification(subscription.data?.limit ?? null, me?.roles ?? []) && <NotificationBell />}
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
          <div className="flex items-center gap-2.5 border-b border-sidebar-border px-5 py-5">
            <img src={logo} alt="شعار نواة" width={1024} height={1024} className="h-9 w-9 rounded-lg bg-white/95 object-contain p-0.5" />
            <div>
              <div className="font-display text-lg font-bold leading-tight text-sidebar-accent-foreground">نواة</div>
              <div className="text-[10px] font-medium tracking-wide text-sidebar-primary/80">الموارد البشرية والرواتب</div>
            </div>
          </div>
          <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
            {visible.map((s) => (
              <div key={s.title}>
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-sidebar-primary/80">{s.title}</div>
                {s.items.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    activeProps={{ className: "bg-sidebar-accent text-sidebar-primary font-semibold shadow-[inset_3px_0_0_var(--color-sidebar-primary)]" }}
                  >
                    <n.icon className="h-4 w-4" />
                    {n.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="border-t border-sidebar-border p-4 text-sm">
            <div className="font-medium text-sidebar-accent-foreground">{me?.profile?.full_name ?? "…"}</div>
            <div className="text-xs opacity-70">{me?.profile?.job_title}</div>
            <button
              onClick={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/auth" });
              }}
              className="mt-3 flex items-center gap-2 text-xs opacity-80 hover:text-sidebar-primary hover:opacity-100"
            >
              <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
            </button>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          {!isPortal && (
            <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-card/95 px-4 py-2.5 backdrop-blur md:hidden">
              <Link to="/dashboard" className="flex items-center gap-2">
                <img src={logo} alt="شعار نواة" width={1024} height={1024} className="h-8 w-8 rounded-lg bg-white/95 object-contain p-0.5" />
                <span className="font-display text-base font-bold">نواة</span>
              </Link>
              <button
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate({ to: "/auth" });
                }}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-destructive"
              >
                <LogOut className="h-3.5 w-3.5" /> خروج
              </button>
            </header>
          )}
          <main className="mx-auto w-full max-w-6xl flex-1 p-6 pb-24 md:p-8 md:pb-8">
            {subscription.isPending ? <p className="text-muted-foreground">جارٍ التحميل…</p> : requiredFeature && !subscription.has(requiredFeature) ? (
              <div className="py-16 text-center"><ShieldCheck className="mx-auto mb-4 h-10 w-10 text-gold" /><h1 className="text-xl font-semibold">{FEATURE_LABELS[requiredFeature]} غير مشمولة في باقتك</h1><p className="mt-3 text-sm text-muted-foreground">{subscription.data?.name ?? "الشركة غير مرتبطة بباقة نشطة"} · تواصل مع مدير النظام لتغيير الباقة.</p></div>
            ) : <Outlet />}
          </main>
          {!isPortal && (
            <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur md:hidden">
              <div className="flex">
                {MOBILE_TABS.filter((t) => (!t.hr || me?.isHr) && allowedPath(t.to)).map((t) => (
                  <Link
                    key={t.to}
                    to={t.to}
                    className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition-colors"
                    activeProps={{ className: "text-gold" }}
                  >
                    <t.icon className="h-5 w-5" />
                    {t.label}
                  </Link>
                ))}
              </div>
            </nav>
          )}
        </div>
      </div>
    </PayLockProvider>
  );
}

export function PageHeader({ title, subtitle, action, pay }: { title: string; subtitle?: string | undefined; action?: ReactNode; pay?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">
        {pay && <PayLockToggle />}
        {action}
      </div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border bg-card shadow-card ${className}`}>{children}</div>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    pending: ["قيد المراجعة", "bg-gold-soft text-accent-foreground"],
    approved: ["معتمد", "bg-secondary text-success"],
    rejected: ["مرفوض", "bg-destructive/10 text-destructive"],
    in_progress: ["جارٍ", "bg-gold-soft text-accent-foreground"],
    completed: ["مكتمل", "bg-secondary text-success"],
    disbursed: ["مصروفة", "bg-secondary text-primary"],
    settled: ["مسددة", "bg-muted text-muted-foreground"],
    draft: ["مسودة", "bg-muted text-muted-foreground"],
    finalized: ["معتمد نهائياً", "bg-primary text-primary-foreground"],
    paid: ["مدفوع", "bg-secondary text-success"],
  };
  const [label, cls] = map[status] ?? [status, "bg-muted text-muted-foreground"];
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}
