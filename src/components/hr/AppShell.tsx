import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Settings2, PencilLine, ListChecks, ShoppingBag, FileText,
  Building2, CalendarDays, Calculator, FileUp, Inbox, LayoutDashboard, LogOut,
  Network, ShieldCheck, Smartphone, Database, Users, Wallet, HandCoins, GitBranch, Fingerprint, Truck, PackageCheck, BarChart3, Lock,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { PayLockProvider, PayLockToggle } from "./PayLock";
import logo from "@/assets/nawah-logo.png";
import { NotificationBell } from "./NotificationBell";
import { useSubscription } from "@/hooks/use-subscription";
import { routeFeature, canReceivePlanNotification, packageGateMessage } from "@/lib/subscription-rules";
import { screenForPath, screenGateReason } from "@/lib/screen-access";
import { MasterCompanySelector } from "./settings/MasterCompanySelector";
import { useMyMenu } from "@/hooks/use-menu-layout";
import { WorkspaceNav } from "./WorkspaceNav";
import { BackButton } from "./BackButton";
import { AssistantLauncher } from "./assistant/AssistantLauncher";
import { FirstPasswordGate } from "./FirstPasswordGate";
import { CompanySetupPrompt } from "./CompanySetupPrompt";
import { Button } from "@/components/ui/button";

type NavItem = { to: string; label: string; icon: typeof Users; hr?: boolean; admin?: boolean; dispatch?: boolean; courier?: boolean; mgr?: boolean; approvals?: boolean };
type NavSection = { title: string; icon: typeof Users; items: NavItem[] };
const MOBILE_TABS: NavItem[] = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard, mgr: true },
  { to: "/inbox", label: "الطلبات", icon: Inbox, approvals: true },
  { to: "/attendance", label: "الحضور", icon: Fingerprint, mgr: true },
  { to: "/m", label: "خدماتي", icon: Smartphone },
  { to: "/courier", label: "توصيلاتي", icon: Truck, courier: true },
  { to: "/payroll", label: "الرواتب", icon: Wallet, hr: true },
];
const SECTIONS: NavSection[] = [
  {
    title: "الرئيسية", icon: LayoutDashboard,
    items: [
      { to: "/dashboard", label: "مركز القيادة", icon: LayoutDashboard, mgr: true },
      { to: "/m", label: "خدماتي", icon: Smartphone },
    ],
  },
  { title: "الطلبات والإجازات", icon: Inbox, items: [{ to: "/inbox", label: "مركز الطلبات", icon: Inbox, approvals: true }] },
  {
    title: "الموظفون", icon: Users,
    items: [
      { to: "/employees", label: "دليل الموظفين", icon: Users, mgr: true },
      { to: "/departments", label: "الأقسام", icon: Building2, mgr: true },
      { to: "/org-chart", label: "الهيكل التنظيمي", icon: Network, mgr: true },
      { to: "/reporting-lines", label: "من يدير من", icon: GitBranch, mgr: true },
    ],
  },
  {
    title: "الحضور والانصراف", icon: Fingerprint,
    items: [
      { to: "/attendance", label: "الحضور اليومي", icon: Fingerprint, mgr: true },
      { to: "/attendance-report", label: "تقرير الحضور", icon: CalendarDays, mgr: true },
      { to: "/attendance-edit", label: "تعديل بأثر رجعي", icon: PencilLine, hr: true },
      { to: "/attendance-import", label: "استيراد البصمة", icon: FileUp, hr: true },
    ],
  },
  {
    title: "الرواتب والمستحقات", icon: Wallet,
    items: [
      { to: "/payroll", label: "مسير الرواتب", icon: Wallet, hr: true },
      { to: "/advances", label: "السلف والأقساط", icon: HandCoins, mgr: true },
      { to: "/end-of-service", label: "مكافأة نهاية الخدمة", icon: Calculator, hr: true },
    ],
  },
  { title: "التقارير", icon: BarChart3, items: [{ to: "/reports", label: "مركز التقارير", icon: BarChart3, hr: true }] },
  { title: "التشغيل والأعمال", icon: ListChecks, items: [
    { to: "/tasks", label: "المهام والتكليفات", icon: ListChecks },
    { to: "/sales", label: "المبيعات والزيارات", icon: ShoppingBag },
    { to: "/forms", label: "النماذج والموافقات", icon: FileText },
  ] },
  {
    // Optional company module: shown only when the company has it and the user has a delivery role.
    title: "التوصيل", icon: Truck,
    items: [
      { to: "/delivery", label: "لوحة التوصيل والتسويات", icon: PackageCheck, dispatch: true },
      { to: "/courier", label: "مهامي في التوصيل", icon: Truck, courier: true },
    ],
  },
  {
    // Every company rule lives in the one settings center; add new settings as a tab there, not as a menu item.
    title: "الإعدادات", icon: Settings2,
    items: [
      { to: "/settings", label: "إعدادات الشركة", icon: Settings2, hr: true },
      { to: "/companies", label: "الشركات وطلبات الديمو", icon: Building2, admin: true },
    ],
  },
];

function isIn(path: string, to: string) {
  return path === to || path.startsWith(`${to}/`) || (to === "/employees" && path.startsWith("/employees/"));
}

export function AppShell() {
  const { data: me } = useMe();
  const subscription = useSubscription();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const requiredFeature = routeFeature(path);
  const navigate = useNavigate();
  const isPortal = path === "/m";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuLayout = useMyMenu();
  // One gate for the menu and the route: role boundary first, then the company package, then the screen granted to this user.
  const gateOf = (to: string) => (to === "/m" || !me ? { allowed: true, reason: "allowed" as const } : screenGateReason(to, me, me.screens, subscription.has));
  const flagOk = (i: NavItem) => (!i.approvals || !!me?.canApprove) && (!i.hr || !!me?.isHr) && (!i.mgr || !!me?.isHr) && (!i.admin || !!me?.roles.includes("admin")) && (!i.dispatch || !!me?.isDispatcher) && (!i.courier || !!me?.isCourier);
  const reasonOf = (i: NavItem) => (flagOk(i) ? gateOf(i.to).reason : "role");
  // A package gap stays in the menu as a locked item so the customer can find the way to upgrade; a role gap stays hidden.
  const canSee = (i: NavItem) => reasonOf(i) === "allowed" || reasonOf(i) === "plan";
  const locked = (i: NavItem) => reasonOf(i) === "plan";
  const visible = menuLayout.sections.map(s => ({ title: s.title, id: s.id, icon: SECTIONS.find(original => original.items.some(i => s.items.includes(i.to)))?.icon ?? Menu, items: s.items.flatMap(key => SECTIONS.flatMap(original => original.items).filter(i => i.to === key && canSee(i))) })).filter(s => s.items.length);
  // Master owns the platform: their own console sidebar; company screens appear only while monitoring a company.
  const monitoring = !!me?.isMaster && !!me.tenantId && me.tenantId !== me.profile?.tenant_id;
  if (me?.isMaster) {
    const platform = { id: "nawah-platform", title: "منصة إدارة نواة", icon: ShieldCheck, items: [
      { to: "/companies", label: "رادار المنصة والشركات", icon: Building2 },
      { to: "/companies/new", label: "بناء شركة جديدة", icon: Network },
      { to: "/data-center", label: "مركز بيانات الشركات", icon: Database },
      { to: "/settings", label: "حوكمة الشاشات والرقابة", icon: Settings2 },
    ] as NavItem[] };
    const company = monitoring ? visible.filter(s => !s.items.some(i => i.to === "/companies")).map(s => ({ ...s, id: `mon-${s.id}`, title: `مراقبة · ${s.title}` })) : [];
    visible.splice(0, visible.length, platform, ...company);
  }
  const screenKey = screenForPath(path);
  const pathGate = !me ? null : screenKey ? gateOf(screenKey) : requiredFeature && !subscription.has(requiredFeature) ? { allowed: false, reason: "plan" as const, feature: requiredFeature } : { allowed: true, reason: "allowed" as const };
  // Only a role, ceiling, granted-screen or parent gap is a permissions answer; a package gap gets its own message.
  const roleDenied = (i: NavItem) => { const r = reasonOf(i); return r === "role" || r === "selection" || r === "parent"; };
  const blocked = !!me && ((!!pathGate && !pathGate.allowed && pathGate.reason !== "plan") || SECTIONS.some((s) => s.items.some((i) => isIn(path, i.to) && roleDenied(i))));
  const packageFeature = pathGate && !pathGate.allowed && pathGate.reason === "plan" ? (pathGate.feature ?? requiredFeature ?? null) : null;
  const packageNotice = packageFeature ? packageGateMessage(packageFeature, subscription.data?.name) : null;
  const employeeOnly = !!me && !me.isHr;
  useEffect(() => { if (employeeOnly && path === "/dashboard") navigate({ to: "/m", replace: true }); }, [employeeOnly, path, navigate]);
  const activeSection = visible.find((s) => s.items.some((i) => isIn(path, i.to)))?.id;
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); };

  if (me?.suspension) return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md rounded-2xl border bg-card p-8 text-center shadow-card">
        <h1 className="text-xl font-bold text-destructive">حساب شركة {me.suspension.name} موقوف مؤقتًا</h1>
        <p className="mt-3 text-sm text-muted-foreground">تم إيقاف الدخول من إدارة منصة نواة. تواصل مع مسؤول شركتك.</p>
        {me.suspension.reason && <p className="mt-3 text-sm">السبب: {me.suspension.reason}</p>}
        <button className="mt-6 text-sm text-primary underline" onClick={signOut}>تسجيل الخروج</button>
      </div>
    </div>
  );
  return (
    <PayLockProvider>
      <div className="flex min-h-screen">
        {!employeeOnly && <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e bg-sidebar print:hidden lg:flex" aria-label="أقسام نواة">
          <Link to="/dashboard" className="px-6 pb-4 pt-6" aria-label="الرئيسية"><img src={logo} alt="شعار نواة" width={240} height={100} className="h-11 w-28 object-contain object-right" /></Link>
          <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
            {visible.map((s) => (
              <div key={s.id}>
                <div className="px-3 pb-1.5 text-[11px] font-semibold text-muted-foreground/80">{s.title}</div>
                {s.items.map((n) => {
                  const on = isIn(path, n.to);
                  const isLocked = locked(n);
                  return (
                    <Link key={n.to} to={n.to} aria-label={isLocked ? `${n.label} — غير مشمولة في باقتك` : n.label} title={isLocked ? "غير مشمولة في باقتك الحالية — اضغط لمعرفة الترقية" : undefined} className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${on ? "bg-sidebar-accent font-semibold text-sidebar-primary" : "text-sidebar-foreground hover:bg-muted hover:text-foreground"} ${isLocked ? "opacity-70" : ""}`}>
                      {on && <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-sidebar-primary" />}
                      <n.icon className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-110" /> <span className="truncate">{n.label}</span>
                      {isLocked && <Lock className="ms-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="m-3 rounded-2xl bg-ink p-4 text-primary-foreground">
            <div className="text-sm font-semibold">{me?.profile?.full_name ?? "…"}</div>
            <div className="truncate text-xs opacity-75">{me?.profile?.job_title}</div>
            <button onClick={signOut} className="mt-3 flex items-center gap-2 text-xs opacity-80 hover:opacity-100"><LogOut className="h-3.5 w-3.5" /> تسجيل الخروج</button>
          </div>
        </aside>}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={`sticky top-0 z-40 border-b glass print:hidden ${isPortal ? "hidden md:block" : ""}`}>
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 md:px-6">
            <BackButton fallback={employeeOnly ? "/m" : "/dashboard"} />
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <button type="button" aria-label="فتح القائمة" className={`grid h-9 w-9 place-items-center rounded-lg border bg-background hover:bg-muted ${employeeOnly ? "" : "lg:hidden"}`}>
                  <Menu className="h-5 w-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" dir="rtl" className="flex w-80 flex-col p-0">
                <SheetHeader className="border-b p-4 text-start">
                  <SheetTitle><img src={logo} alt="شعار نواة" width={240} height={100} className="h-10 w-24 object-contain" /></SheetTitle>
                </SheetHeader>
                <nav className="flex-1 overflow-y-auto px-2 py-2" aria-label="القائمة الرئيسية">
                  <Accordion type="single" collapsible defaultValue={activeSection ?? ""}>
                    {visible.map((s) => (
                      <AccordionItem key={s.id} value={s.id} className="border-b-0">
                        <AccordionTrigger className={`rounded-xl px-3 py-2.5 text-sm hover:bg-muted hover:no-underline ${activeSection === s.id ? "text-primary" : ""}`}>
                          <span className="flex items-center gap-2"><s.icon className="h-4 w-4" /> {s.title}</span>
                        </AccordionTrigger>
                        <AccordionContent className="pb-1">
                          {s.items.map((n) => (
                            <Link key={n.to} to={n.to} onClick={() => setMenuOpen(false)}
                              aria-label={locked(n) ? `${n.label} — غير مشمولة في باقتك` : n.label}
                              className="flex items-center gap-3 rounded-lg py-2 pe-3 ps-9 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary font-semibold" }}>
                              <n.icon className="h-4 w-4" /> {n.label}
                              {locked(n) && <Lock className="ms-auto h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                            </Link>
                          ))}
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </nav>
                <div className="border-t p-4 text-sm">
                  <div className="font-medium">{me?.profile?.full_name ?? "…"}</div>
                  <div className="text-xs text-muted-foreground">{me?.profile?.job_title}</div>
                  <button onClick={signOut} className="mt-3 flex items-center gap-2 text-xs text-muted-foreground hover:text-destructive">
                    <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
                  </button>
                </div>
              </SheetContent>
            </Sheet>

            <Link to={employeeOnly ? "/m" : "/dashboard"} className={`me-2 shrink-0 ${employeeOnly ? "" : "lg:hidden"}`} aria-label="الرئيسية">
              <img src={logo} alt="شعار نواة" width={240} height={100} className="h-9 w-20 object-contain" />
            </Link>

            <MasterCompanySelector />
            {monitoring && <span className="hidden rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent-foreground sm:inline">وضع مراقبة — قراءة فقط</span>}
            <div className="ms-auto flex items-center gap-2">
              {!isPortal && subscription.has("notifications") && canReceivePlanNotification(subscription.data?.limit ?? null, me?.roles ?? []) && <NotificationBell />}
              <DropdownMenu dir="rtl" modal={false}>
                <DropdownMenuTrigger className="flex items-center gap-2 rounded-full border bg-background py-1 pe-3 ps-1 text-sm outline-none hover:bg-muted" aria-label="حسابي">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{(me?.profile?.full_name ?? "؟").trim().charAt(0)}</span>
                  <span className="hidden max-w-32 truncate sm:inline">{me?.profile?.full_name ?? "…"}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48 rounded-xl">
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">{me?.profile?.job_title}</div>
                  <DropdownMenuItem onClick={signOut} className="cursor-pointer gap-2 text-destructive"><LogOut className="h-4 w-4" /> تسجيل الخروج</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 md:p-8 md:pb-8">
          {!me ? <p className="text-muted-foreground">جارٍ التحميل…</p> : blocked ? <div className="py-16 text-center"><ShieldCheck className="mx-auto mb-4 h-10 w-10 text-gold" /><h1 className="text-xl font-semibold">هذه الصفحة غير متاحة لدورك</h1></div> : subscription.isPending ? <p className="text-muted-foreground">جارٍ التحميل…</p> : packageNotice ? (
            <div className="py-16 text-center"><ShieldCheck className="mx-auto mb-4 h-10 w-10 text-gold" /><h1 className="text-xl font-semibold">{packageNotice.title}</h1><p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">{packageNotice.body}</p><Button asChild className="mt-6"><Link to="/pricing">قارن الباقات واطلب الترقية</Link></Button></div>
          ) : <><FirstPasswordGate /><CompanySetupPrompt /><WorkspaceNav /><Outlet /></>}
        </main>
        {me && !me.isMaster && !me.suspension && <AssistantLauncher userId={me.user.id} eligible={me.isHr || me.canApprove} />}
        {!isPortal && (
          <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur md:hidden print:hidden">
            <div className="flex">
              {visible.flatMap(s => s.items).filter(i => !locked(i) && MOBILE_TABS.some(t => t.to === i.to)).map((t) => (
                <Link key={t.to} to={t.to}
                  className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition-colors"
                  activeProps={{ className: "text-primary" }}>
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
      <div className="flex max-w-full flex-wrap items-center gap-2">
        {pay && <PayLockToggle />}
        {action}
      </div>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-border/60 bg-card shadow-card ${className}`}>{children}</div>;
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
