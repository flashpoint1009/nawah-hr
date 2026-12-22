import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check, ChevronLeft, Clock, FileText, Fingerprint, Home, Truck, LayoutDashboard, LogOut, Plus, Users, Wallet, X, ListTree, MapPin, Wifi, WifiOff, Loader2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/hr/AppShell";
import { BackButton } from "@/components/hr/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { todayCairo } from "@/hooks/use-hr-data";
import { monthDaysPresent, portalMonthReport, teamAbsentToday, teamPending } from "@/lib/portal-rules";
import { MyAttendanceReport, attendanceTime } from "@/components/hr/MyAttendanceReport";
import { checkMobileLocation, recordGpsPunch } from "@/lib/gps-attendance.functions";
import logo from "@/assets/nawah-logo.png";
import { useSubscription } from "@/hooks/use-subscription";
import { usePolicyFor } from "@/hooks/use-plan-policy";
import { canReceivePlanNotification, requestFeature } from "@/lib/subscription-rules";
import { monthRange } from "@/lib/date-range";
import { screenAllowed } from "@/lib/screen-access";
import { useServerFn } from "@tanstack/react-start";
import { registerPunchDevice } from "@/lib/device-registration.functions";
import { punchDeviceId } from "@/lib/punch-device";
import { useMyMenu } from "@/hooks/use-menu-layout";
import { MENU_ITEMS, visibleMenu } from "@/lib/menu-layout";
import { METHOD_LABELS, methodAvailable, needsGps, needsSelfie, parseAttendanceConfig } from "@/lib/mobile-attendance";
import { SelfieCapture } from "@/components/hr/SelfieCapture";
import { NotificationBell } from "@/components/hr/NotificationBell";
import { useAttendanceReadiness } from "@/hooks/use-attendance-readiness";
import { useDeviceHeartbeat, useOfflinePunches } from "@/hooks/use-field-phone";
import { TeamDeviceStatus } from "@/components/hr/TeamDeviceStatus";

export const Route = createFileRoute("/_authenticated/m")({
  staticData: { sitemap: false },
  head: () => pageHead("خدماتي | نواة", "خدمات الموظف في نواة: تسجيل الحضور وتقرير الأيام والطلبات والرواتب."),
  component: MobilePortal,
});

const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر", mission: "مأمورية" };
const fmtTime = attendanceTime;

type Tab = "home" | "requests" | "team" | "me";

function MobilePortal() {
  const subscription = useSubscription();
  const { data: me } = useMe();
  const can = (key: string) => !!me && screenAllowed(key, me, me.screens, subscription.has);
  const navigate = useNavigate();
  const registerDevice = useServerFn(registerPunchDevice);
  const recordPunch = useServerFn(recordGpsPunch);
  const checkLocation = useServerFn(checkMobileLocation);
  const { online, locate } = useAttendanceReadiness();
  const locationCheck = useMutation({
    mutationFn: async () => {
      if (online === false) throw new Error("لا يوجد اتصال؛ حاول بعد عودة الإنترنت");
      const pos = await locate();
      const result = await checkLocation({ data: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: pos.coords.accuracy } });
      return { ...result, accuracy: Math.round(pos.coords.accuracy), checkedAt: Date.now() };
    },
  });
  const [tab, setTab] = useState<Tab>("home");
  const [dockHidden, setDockHidden] = useState(false);
  const lastY = useRef(0);
  // Facebook-style dock: hides while scrolling down, flies back up on scroll up.
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;
      if (delta > 6 && y > 120) setDockHidden(true);
      else if (delta < -6 || y <= 120) setDockHidden(false);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if ((tab === "requests" && !can("self:requests")) || (tab === "team" && !can("self:team")) || (tab === "me" && !can("self:pay"))) setTab("home");
  }, [tab, me, subscription.data]);
  const [askOpen, setAskOpen] = useState(false);
  const [selfieOpen, setSelfieOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [customMenuOpen, setCustomMenuOpen] = useState(false);
  const customMenu = useMyMenu();
  const portalMenu = visibleMenu(customMenu.sections, key => key !== "/m" && can(key));
  const openMenuItem = (key: string) => {
    setCustomMenuOpen(false);
    if (key === "self:requests") setTab("requests");
    else if (key === "self:team") setTab("team");
    else if (key === "self:pay") setTab("me");
    else if (key === "self:report") setReportOpen(true);
    else if (key === "self:attendance") { setTab("home"); window.scrollTo({ top: 0, behavior: "smooth" }); }
  };
  const today = todayCairo();
  const ym = today.slice(0, 7);
  const uid = me?.user.id;
  useDeviceHeartbeat(!!uid && !!me?.profile?.tenant_id);
  const offline = useOfflinePunches(uid, online, (msg) => { toast.success(msg); qc.invalidateQueries({ queryKey: ["portal"] }); }, (msg) => toast.error(msg));

  const portal = useQuery({
    queryKey: ["portal", uid, ym],
    enabled: !!uid,
    queryFn: async () => {
      if (!uid) throw new Error("سجل الدخول لعرض حضورك");
      const [att, leaves, reqs, advances, team, teamAtt, teamLeaves, teamReqs, holidays] = await Promise.all([
        supabase.from("hr_attendance").select("*").eq("user_id", uid).gte("date", ym + "-01").lte("date", monthRange(ym).to),
        supabase.from("hr_leave_requests").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("hr_requests").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("hr_advances").select("id,total_amount,installments_count,status,created_at").eq("user_id", uid).order("created_at", { ascending: false }),
        supabase.from("profiles_access").select("*").eq("manager_id", uid),
        supabase.from("hr_attendance").select("*").eq("date", today),
        supabase.from("hr_leave_requests").select("*").eq("status", "pending"),
        supabase.from("hr_requests").select("*").eq("status", "pending"),
        supabase.from("hr_official_holidays").select("holiday_date,name").gte("holiday_date", ym + "-01").lte("holiday_date", monthRange(ym).to),
      ]);
      for (const result of [att, leaves, reqs, advances, holidays, team, teamAtt, teamLeaves, teamReqs]) if (result.error) throw result.error;
      return {
        att: att.data ?? [], leaves: leaves.data ?? [], reqs: reqs.data ?? [], advances: advances.data ?? [],
        team: team.data ?? [], teamAtt: teamAtt.data ?? [],
        teamLeaves: teamLeaves.data ?? [], teamReqs: teamReqs.data ?? [],
        holidays: holidays.data ?? [],
      };
    },
    refetchInterval: 60_000,
  });

  const { policyFor } = usePolicyFor();
  const policy = policyFor(me?.profile);

  const gpsEnabled = useQuery({
    queryKey: ["mobile-attendance", me?.user.id, me?.profile?.tenant_id, me?.profile?.site_id],
    enabled: !!me?.profile?.tenant_id,
    queryFn: async () => {
      const tenantId = me?.profile?.tenant_id;
      if (!tenantId) throw new Error("لا توجد شركة");
      const { data, error } = await supabase.rpc("mobile_attendance_config", { _tenant: tenantId });
      if (error) throw error;
      return parseAttendanceConfig(data);
    },
  });
  const punch = useMutation({
    mutationFn: async (selfie?: string) => {
      if (!can("self:attendance")) throw new Error("تسجيل الحضور غير متاح لحسابك");
      const config = gpsEnabled.data;
      if (!config || !methodAvailable(config)) throw new Error("طريقة الحضور غير متاحة");
      if (online === false) {
        if (config.method !== "gps") throw new Error("لا يوجد اتصال؛ السيلفي يحتاج إنترنت. حاول بعد عودة الإنترنت");
        const pos = await locate();
        if (!offline.save(pos)) throw new Error("محفوظ عندك بصمة بالفعل بانتظار الإنترنت");
        return { kind: "offline" as const, site: "" };
      }
      const deviceId = punchDeviceId();
      await registerDevice({ data: { fingerprint: deviceId, model: navigator.userAgent.slice(0, 180) } });
      const pos = needsGps(config.method) ? await locate() : null;
      return recordPunch({ data: { ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: pos.coords.accuracy } : {}), selfie, device_id: deviceId } });
    },
    onSuccess: (r) => {
      toast.success(r.kind === "offline" ? "حُفظت البصمة بوقتها الحقيقي على الموبايل، وستُرسل تلقائيًا عند عودة الإنترنت" : r.kind === "check_in" ? `تم تسجيل الحضور — ${r.site}` : `تم تسجيل الانصراف — ${r.site}`);
      qc.invalidateQueries({ queryKey: ["portal"] });
      setSelfieOpen(false);
    },
    onError: (e) => toast.error(e.message.includes("denied") || e.message.includes("permission") ? "اسمح بالوصول للموقع من إعدادات المتصفح" : e.message),
  });

  const d = portal.data;
  const reportDays = useMemo(() => portalMonthReport(d?.att ?? [], d?.leaves ?? [], d?.reqs ?? [], d?.holidays ?? [], ym, today, policy.weekend_days, me?.profile?.hire_date, policy.attendance_start_date), [d, ym, today, policy.weekend_days, me?.profile?.hire_date, policy.attendance_start_date]);
  const days = useMemo(() => monthDaysPresent(d?.att ?? [], ym, today, policy.weekend_days, policy.attendance_start_date), [d, ym, today, policy.weekend_days, policy.attendance_start_date]);
  const todayRow = d?.att.find((a) => a.date === today);
  const teamIds = (d?.team ?? []).map((t) => t.id).filter((id): id is string => typeof id === "string");
  const isManager = teamIds.length > 0;
  const pending = useMemo(
    () => [
      ...teamPending(d?.teamLeaves ?? [], teamIds).map((l) => ({ ...l, kind: "leave" as const })),
      ...teamPending(d?.teamReqs ?? [], teamIds).map((r) => ({ ...r, kind: "req" as const })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [d, teamIds],
  );
  const absentToday = useMemo(
    () => teamAbsentToday(teamIds, d?.teamAtt ?? [], [...(d?.teamLeaves ?? []), ...(d?.leaves ?? [])], today),
    [teamIds, d, today],
  );
  const nameOf = (id: string) => d?.team.find((t) => t.id === id)?.full_name ?? "—";

  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: async ({ item, status }: { item: (typeof pending)[number]; status: "approved" | "rejected" }) => {
      const table = item.kind === "leave" ? "hr_leave_requests" : "hr_requests";
      const { data, error } = await supabase.from(table).update({ status, decided_by: uid ?? null, decided_at: new Date().toISOString() }).eq("id", item.id).eq("status", "pending").select("id").single();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ القرار");
    },
    onSuccess: () => { toast.success("تم حفظ القرار"); qc.invalidateQueries({ queryKey: ["portal"] }); qc.invalidateQueries({ queryKey: ["inbox"] }); },
    onError: (e) => toast.error(e.message),
  });

  const pay = useQuery({
    queryKey: ["my-payslips", uid],
    enabled: !!uid && tab === "me" && can("self:pay"),
    queryFn: async () => {
      if (!uid) throw new Error("سجل الدخول");
      const { data, error } = await supabase.from("payroll_entries").select("id,net_salary,payroll_run_id,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      const ids = (data ?? []).map((e) => e.payroll_run_id);
      // Self-service shows only approved payslips — drafts never reach the employee, even HR's own.
      const runs = ids.length ? (await supabase.from("payroll_runs").select("id,period_start,period_end,status").in("id", ids).in("status", ["finalized", "paid"])).data ?? [] : [];
      return (data ?? []).flatMap((e) => { const run = runs.find((r) => r.id === e.payroll_run_id); return run ? [{ ...e, run }] : []; });
    },
  });

  const past = reportDays.filter((x) => x.date <= today);
  const stats = {
    absent: past.filter((x) => x.status === "absent" || (policy.unrecorded_day_unpaid && x.status === "unrecorded" && x.date < today)).length,
    lateDays: past.filter((x) => x.status === "late").length,
    lateMin: (d?.att ?? []).reduce((s, a) => s + (a.late_minutes ?? 0), 0),
    permMin: reportDays.reduce((s, x) => s + x.permissionMinutes, 0),
    permCount: reportDays.filter((x) => x.permissionMinutes > 0).length,
  };
  const punchDone = !!todayRow?.check_in_at && !!todayRow?.check_out_at;
  const punchHint = gpsEnabled.isPending ? "جارٍ التحقق من تسجيل الحضور…" : gpsEnabled.isError ? "تعذر التحقق من إتاحة الحضور" : !gpsEnabled.data || !methodAvailable(gpsEnabled.data) ? "تسجيل الحضور بالموبايل غير متاح؛ راجع المسؤول" : punch.isPending ? "جارٍ تسجيل الحضور…" : !todayRow?.check_in_at ? "اضغط البصمة بالأسفل لتسجيل الحضور" : !todayRow?.check_out_at ? "اضغط البصمة بالأسفل لتسجيل الانصراف" : "تم تسجيل حضور اليوم";
  const showCourier = can("/courier");

  const tabBtn = (key: Tab, label: string, Icon: typeof Home) => (
    <button key={key} onClick={() => setTab(key)} className={`press flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${tab === key ? "text-primary" : "text-muted-foreground"}`}>
      <span className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${tab === key ? "bg-tint-teal" : ""}`}><Icon className="h-5 w-5" /></span>{label}
    </button>
  );

  const firstName = (me?.profile?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Cairo" }).format(new Date()));
  const greeting = hour < 12 ? "صباح الخير" : "مساء الخير";
  const ringR = 34, ringC = 2 * Math.PI * ringR;
  const monthLabel = new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric", timeZone: "Africa/Cairo" }).format(new Date(`${today}T12:00:00Z`));

  return (
    <div className="mx-auto max-w-md pb-32">
      {/* Greeting header */}
      <header className="rise-in flex items-center justify-between gap-3 pb-5 pt-2">
        <div className="min-w-0">
          <img src={logo} alt="شعار نواة" width={240} height={100} className="mb-3 h-8 w-20 object-contain object-right" />
          <h1 className="truncate font-display text-2xl font-bold">{greeting} يا {firstName || "…"}</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">{me?.profile?.job_title ?? "يوم جديد .. لفرص جديدة"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1"><BackButton className="md:hidden" fallback="/m" />{subscription.has("notifications") && canReceivePlanNotification(subscription.data?.limit ?? null, me?.roles ?? []) && <NotificationBell />}<Button variant="outline" size="icon" aria-label="قوائمي" title="قوائمي" onClick={() => setCustomMenuOpen(true)}><ListTree className="h-5 w-5" /></Button></div>
      </header>

      {tab === "home" && (
        <div className="space-y-4">
          {me?.canApprove && (
            <Link to="/inbox" className="press rise-in flex items-center justify-between gap-3 rounded-3xl bg-tint-teal p-4">
              <span className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-card text-primary shadow-card"><Check className="h-5 w-5" /></span><span><span className="block font-semibold">طلبات بانتظار إقراري</span><span className="text-xs text-muted-foreground">{portal.isPending ? "جارٍ التحميل…" : portal.isError ? "تعذر تحميل الطلبات" : `${pending.length.toLocaleString("ar-EG")} طلب بانتظار القرار`}</span></span></span>
              <ChevronLeft className="h-5 w-5 shrink-0 text-primary" />
            </Link>
          )}
          {/* Month attendance — hero card with ring */}
          {can("self:report") && <button type="button" onClick={() => setReportOpen(true)} aria-label="فتح تقرير أيام حضوري هذا الشهر" disabled={portal.isPending || portal.isError} className="press rise-in relative block w-full overflow-hidden rounded-3xl bg-ink p-5 text-right text-primary-foreground shadow-float disabled:opacity-80">
            <span aria-hidden className="absolute -left-10 -top-10 h-40 w-40 rounded-full bg-primary-foreground/5" />
            <div className="relative flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-sm opacity-85">أيام حضورك هذا الشهر</span>
                <div className="num mt-2 font-display text-5xl font-bold leading-none">{days.attended}<span className="text-2xl font-semibold text-primary-foreground/70"> / {days.elapsedWorkdays}</span></div>
                <div className="mt-3 flex items-center gap-1.5 text-xs opacity-80">{monthLabel} · اضغط لعرض كل يوم <ChevronLeft className="h-3.5 w-3.5" /></div>
              </div>
              <svg viewBox="0 0 80 80" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden>
                <circle cx="40" cy="40" r={ringR} fill="none" strokeWidth="8" className="stroke-primary-foreground/15" />
                <circle cx="40" cy="40" r={ringR} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-ring transition-[stroke-dashoffset] duration-1000" strokeDasharray={ringC} strokeDashoffset={ringC * (1 - Math.min(100, days.pct) / 100)} />
              </svg>
            </div>
          </button>}

          {/* Stats tiles */}
          {can("self:report") && <div className="rise-in grid grid-cols-3 gap-3 [animation-delay:80ms]">
            <Stat icon={Clock} tile="bg-tint-coral" tone="text-gold" value={stats.lateDays} label="تأخير" hint={`${stats.lateMin} دقيقة`} />
            <Stat icon={X} tile="bg-tint-coral" tone="text-destructive" value={stats.absent} label="غياب" hint="يوم" />
            <Stat icon={FileText} tile="bg-tint-ink" tone="text-primary" value={stats.permCount} label="أذونات" hint={`${stats.permMin} دقيقة`} />
          </div>}

          {/* Today timeline */}
          <div className="rise-in rounded-3xl bg-card p-5 shadow-card [animation-delay:140ms]">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Fingerprint className="h-4 w-4 text-primary" /> حضور اليوم</h2>
              {todayRow && <StatusBadge status={todayRow.status === "present" ? "approved" : todayRow.status === "late" ? "pending" : "rejected"} />}
            </div>
            <ol className="relative mt-4 space-y-4 border-s-2 border-dashed border-border ps-5">
              <li className="relative"><span className={`absolute -start-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-card ${todayRow?.check_in_at ? "bg-success" : "bg-border"}`} /><div className="flex items-center justify-between"><span className="text-sm font-medium">بصمة الدخول</span><span className="num font-display text-base font-bold" dir="ltr">{fmtTime(todayRow?.check_in_at ?? null)}</span></div></li>
              <li className="relative"><span className={`absolute -start-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-card ${todayRow?.check_out_at ? "bg-muted-foreground" : "bg-border"}`} /><div className="flex items-center justify-between"><span className="text-sm font-medium">بصمة الخروج</span><span className="num font-display text-base font-bold" dir="ltr">{fmtTime(todayRow?.check_out_at ?? null)}</span></div></li>
            </ol>
            <p className="mt-4 rounded-2xl bg-tint-teal px-3 py-2 text-center text-xs text-muted-foreground">{punchHint}</p>
            {offline.pending.length > 0 && <p role="status" className="mt-2 rounded-2xl bg-gold-soft px-3 py-2 text-center text-xs text-accent-foreground">{offline.pending.length} بصمة محفوظة بوقتها الحقيقي بانتظار الإنترنت</p>}
            {can("self:attendance") && <div className="mt-3 space-y-2 border-t pt-3 text-xs" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`flex items-center gap-1.5 ${online === false ? "text-destructive" : "text-muted-foreground"}`}>{online === false ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}{online === null ? "جارٍ فحص الاتصال" : online ? "الجهاز متصل بالشبكة" : "غير متصل — لم تُحفظ بصمة"}</span>
                {gpsEnabled.data && <span className="text-muted-foreground">{METHOD_LABELS[gpsEnabled.data.method]}</span>}
              </div>
              {gpsEnabled.data && methodAvailable(gpsEnabled.data) && needsGps(gpsEnabled.data.method) && <>
                <Button variant="outline" size="sm" className="w-full" disabled={online !== true || locationCheck.isPending} onClick={() => locationCheck.mutate()}>{locationCheck.isPending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <MapPin className="h-4 w-4" />}فحص نطاق الموقع</Button>
                {locationCheck.isError && <p role="alert" className="text-destructive">{locationCheck.error.message}</p>}
                {locationCheck.data && <p className={locationCheck.data.ok ? "text-primary" : "text-destructive"}>{locationCheck.data.message} · دقة ±{locationCheck.data.accuracy} متر · {new Date(locationCheck.data.checkedAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}</p>}
              </>}
            </div>}
          </div>
          {portal.isError && <p role="alert" className="text-sm text-destructive">تعذر تحميل تقرير الحضور. <Button variant="link" onClick={() => portal.refetch()}>إعادة المحاولة</Button></p>}
        </div>
      )}

      {tab === "requests" && can("self:requests") && (
        <div className="space-y-3">
          {[...(d?.leaves ?? []).map((l) => ({
            key: "l" + l.id,
            title: `إجازة ${LEAVE[l.leave_type] ?? l.leave_type}`,
            detail: `${l.start_date} ← ${l.end_date} · ${l.days} يوم`,
            status: l.status,
          })), ...(d?.reqs ?? []).map((r) => ({
            key: "r" + r.id,
            title: r.kind === "overtime" ? "عمل إضافي" : "إذن",
            detail: `${r.request_date} · ${r.minutes} دقيقة`,
            status: r.status,
          })), ...(d?.advances ?? []).map((a) => ({
            key: "a" + a.id,
            title: "سلفة",
            detail: `${Number(a.total_amount).toLocaleString("ar-EG")} ج.م · ${a.installments_count} أقساط`,
            status: a.status,
          }))].map((i) => (
            <div key={i.key} className="flex items-center justify-between rounded-2xl border bg-card p-4 shadow-card">
              <div>
                <div className="text-sm font-semibold">{i.title}</div>
                <div className="num mt-0.5 text-xs text-muted-foreground" dir="ltr">{i.detail}</div>
              </div>
              <StatusBadge status={i.status} />
            </div>
          ))}
          {(d?.leaves.length ?? 0) + (d?.reqs.length ?? 0) + (d?.advances.length ?? 0) === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">لم تقدم أي طلب بعد — اضغط + لطلب جديد.</p>
          )}
        </div>
      )}

      {tab === "team" && isManager && can("self:team") && (
        <div className="space-y-4">
          <TeamDeviceStatus ids={teamIds} nameOf={nameOf} />
          {absentToday.length > 0 && (
            <div className="rounded-2xl border border-gold bg-gold-soft p-4">
              <h2 className="text-sm font-semibold text-accent-foreground">لم يسجلوا حضور اليوم ({absentToday.length})</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {absentToday.map((id) => (
                  <span key={id} className="rounded-full bg-card px-3 py-1 text-xs font-medium shadow-card">{nameOf(id)}</span>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-3">
            {pending.map((i) => (
              <div key={i.kind + i.id} className="rounded-2xl border bg-card p-4 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{nameOf(i.user_id)}</span>
                  <StatusBadge status={i.status} />
                </div>
                <div className="num mt-1 text-xs text-muted-foreground" dir="ltr">
                  {i.kind === "leave"
                    ? `إجازة ${LEAVE[i.leave_type] ?? i.leave_type} · ${i.start_date} ← ${i.end_date} · ${i.days} يوم`
                    : `${i.request_date} · ${i.minutes} دقيقة`}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ item: i, status: "approved" })}>
                    <Check className="h-4 w-4" /> اعتماد
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1" disabled={decide.isPending} onClick={() => decide.mutate({ item: i, status: "rejected" })}>
                    <X className="h-4 w-4" /> رفض
                  </Button>
                </div>
              </div>
            ))}
            {pending.length === 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">لا توجد طلبات بانتظار قرارك.</p>
            )}
          </div>
        </div>
      )}

      {tab === "me" && can("self:pay") && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">قسائم راتبي</h2>
          {pay.isPending && <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>}
          {pay.isError && <p role="alert" className="text-sm text-destructive">تعذر تحميل القسائم.</p>}
          {pay.data?.map((p) => (
            <Link key={p.id} to="/payslip/$id" params={{ id: p.id }} className="flex items-center justify-between rounded-2xl border bg-card p-4 shadow-card">
              <span>
                <span className="num block text-sm font-semibold" dir="ltr">{p.run ? `${p.run.period_start} ← ${p.run.period_end}` : p.created_at.slice(0, 10)}</span>
                <span className="num text-xs text-muted-foreground">صافي: {Number(p.net_salary).toLocaleString("ar-EG")} ج.م</span>
              </span>
              <span className="flex items-center gap-2">{p.run && <StatusBadge status={p.run.status} />}<ChevronLeft className="h-4 w-4 text-muted-foreground" /></span>
            </Link>
          ))}
          {pay.data?.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">لا توجد قسائم راتب بعد.</p>}
          {me?.isHr && (
            can("/dashboard") && <Link to="/dashboard" className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-4 text-sm font-medium shadow-card"><LayoutDashboard className="h-4 w-4 text-gold" /> فتح التطبيق الكامل</Link>
          )}
          <button onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }} className="flex w-full items-center justify-center gap-2 rounded-2xl border bg-card p-4 text-sm font-medium text-destructive shadow-card">
            <LogOut className="h-4 w-4" /> تسجيل الخروج
          </button>
        </div>
      )}

      {/* FAB — new request */}
      {can("self:requests") && <button
        onClick={() => setAskOpen(true)}
        aria-label="طلب جديد"
        className={`press fixed bottom-28 left-5 z-40 grid h-12 w-12 place-items-center rounded-2xl bg-gold text-gold-foreground shadow-gold transition-all duration-300 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] ${dockHidden ? "translate-y-24 opacity-0" : "opacity-100"}`}
      >
        <Plus className="h-5 w-5" />
      </button>}
      {can("self:requests") && <QuickRequest open={askOpen} onClose={() => setAskOpen(false)} />}
      {can("self:report") && <MyAttendanceReport open={reportOpen} onOpenChange={setReportOpen} days={reportDays} month={ym} />}
      <SelfieCapture open={selfieOpen} onClose={() => setSelfieOpen(false)} onCapture={jpeg => punch.mutate(jpeg)} busy={punch.isPending} />
      <Dialog open={customMenuOpen} onOpenChange={setCustomMenuOpen}><DialogContent dir="rtl" className="max-h-[80vh] max-w-sm overflow-y-auto"><DialogHeader><DialogTitle>قوائمي</DialogTitle></DialogHeader>{customMenu.isError ? <p role="alert" className="text-destructive">تعذر تحميل القوائم.</p> : portalMenu.map(s => <div key={s.id}><h3 className="mb-2 text-sm font-semibold text-primary">{s.title}</h3>{s.items.map(key => key.startsWith("/") ? <Link key={key} to={key} onClick={() => setCustomMenuOpen(false)} className="flex items-center justify-between border-b py-3 text-sm">{MENU_ITEMS.find(c => c.key === key)?.label}<ChevronLeft className="h-4 w-4" /></Link> : <Button key={key} variant="ghost" className="h-auto w-full justify-between rounded-none border-b py-3" onClick={() => openMenuItem(key)}>{MENU_ITEMS.find(c => c.key === key)?.label}<ChevronLeft className="h-4 w-4" /></Button>)}</div>)}</DialogContent></Dialog>

      {/* Bottom bar with the fingerprint in the middle */}
      {!can("self:pay") && <Button variant="ghost" className="mt-6 w-full text-destructive" onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }}><LogOut className="h-4 w-4" /> تسجيل الخروج</Button>}
      <nav className={`fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-[28px] border border-border/60 glass shadow-float transition-transform duration-300 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] ${dockHidden ? "translate-y-[160%]" : ""}`}>
        <div className="flex items-end px-1">
          {tabBtn("home", "الرئيسية", Home)}
          {can("self:requests") && tabBtn("requests", "طلباتي", FileText)}
          <div className="flex flex-1 flex-col items-center">
            <Button
              type="button"
              onClick={() => gpsEnabled.data && needsSelfie(gpsEnabled.data.method) ? setSelfieOpen(true) : punch.mutate(undefined)}
              disabled={online === null || (online === false && gpsEnabled.data?.method !== "gps") || !can("self:attendance") || !gpsEnabled.data || !methodAvailable(gpsEnabled.data) || punch.isPending || punchDone}
              aria-label={todayRow?.check_in_at ? "تسجيل الانصراف بالبصمة" : "تسجيل الحضور بالبصمة"}
              className="press relative -mt-8 grid h-[70px] w-[70px] place-items-center rounded-full bg-teal-grad text-primary-foreground shadow-glow ring-4 ring-card disabled:opacity-70"
            >
              {!punchDone && <span aria-hidden className="ripple-ring absolute inset-0 rounded-full border-2 border-ring" />}
              {punch.isPending && <span className="absolute inset-0 animate-ping rounded-full bg-ring/40 motion-reduce:animate-none" />}
              <Fingerprint className="relative h-9 w-9" strokeWidth={1.5} />
            </Button>
            <span className="pb-2 pt-1 text-[11px] font-medium text-muted-foreground">{punchDone ? "تم" : todayRow?.check_in_at ? "انصراف" : "بصمة"}</span>
          </div>
          {showCourier ? (
            <Link to="/courier" className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"><Truck className="h-5 w-5" />توصيلاتي</Link>
          ) : isManager && can("self:team") ? tabBtn("team", "فريقي", Users) : <div className="flex-1" />}
          {can("self:pay") && tabBtn("me", "راتبي", Wallet)}
        </div>
      </nav>
    </div>
  );
}

function QuickRequest({ open, onClose }: { open: boolean; onClose: () => void }) {
  const subscription = useSubscription();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [kind, setKind] = useState(subscription.has("leaves") ? "annual" : "permission");
  const [f, setF] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = useMutation({
    mutationFn: async () => {
      if (!me || !screenAllowed("self:requests", me, me.screens, subscription.has)) throw new Error("الطلبات غير متاحة لحسابك");
      if (!subscription.has(requestFeature(kind))) throw new Error("نوع الطلب غير مشمول في الباقة");
      const uid = me?.user.id;
      const tenant_id = me?.profile?.tenant_id;
      if (!uid || !tenant_id) throw new Error("راجع بيانات الطلب");
      if (kind === "advance") {
        const amount = Number(f["amount"]);
        const count = Number(f["installments"] || 1);
        if (!(amount > 0)) throw new Error("اكتب مبلغ السلفة المطلوب");
        if (!Number.isInteger(count) || count < 1 || count > 12) throw new Error("عدد الأقساط من 1 إلى 12");
        const adv = await supabase.from("hr_advances").insert({ user_id: uid, tenant_id, total_amount: amount, installments_count: count });
        if (adv.error) throw adv.error;
        return;
      }
      const start = f['start'];
      if (!start) throw new Error("راجع بيانات الطلب");
      const res = ["annual", "casual", "sick", "mission"].includes(kind)
        ? await supabase.from("hr_leave_requests").insert({ user_id: uid, tenant_id, leave_type: kind, start_date: start, end_date: f["end"] || start, reason: f["reason"] ?? null })
        : await supabase.from("hr_requests").insert({ user_id: uid, tenant_id, kind, request_date: start, minutes: Number(f["minutes"]), reason: f["reason"] ?? null });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      toast.success(kind === "casual" ? "تم تسجيل الإجازة العارضة واعتمادها" : "تم إرسال الطلب");
      setF({}); onClose(); qc.invalidateQueries({ queryKey: ["portal"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const isLeave = ["annual", "casual", "sick", "mission"].includes(kind);
  const isAdvance = kind === "advance";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm rounded-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="font-display">طلب جديد</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
          <div className="space-y-1.5">
            <Label>نوع الطلب</Label>
            <select className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
              {subscription.has("leaves") ? <><option value="annual">إجازة اعتيادية</option><option value="casual">إجازة عارضة</option><option value="sick">إجازة مرضية</option></> : <option value="annual" disabled>إجازة اعتيادية (غير مشمولة في باقة الشركة)</option>}
              {subscription.has("missions") && <option value="mission">مأمورية</option>}
              {subscription.has("overtime") && <option value="overtime">عمل إضافي</option>}
              <option value="permission">إذن</option>
              {subscription.has("advances") ? <option value="advance">سلفة من الراتب</option> : <option value="advance" disabled>سلفة من الراتب (غير مشمولة في باقة الشركة)</option>}
            </select>
            {!subscription.has("leaves") && <p className="text-xs text-muted-foreground">الإجازات غير مشمولة في باقة شركتك الحالية، اطلب من الإدارة تفعيلها.</p>}
          </div>
          {isAdvance && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>المبلغ (ج.م)</Label>
                <Input type="number" min={1} step="0.01" required value={f["amount"] ?? ""} onChange={set("amount")} className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label>عدد الأقساط</Label>
                <Input type="number" min={1} max={12} required value={f["installments"] ?? ""} onChange={set("installments")} className="rounded-xl" />
              </div>
            </div>
          )}
          {isLeave && (
            <div className="space-y-1.5">
              <Label>الفترة (من – إلى)</Label>
              <DateRangePicker presets={false} align="center" className="w-full rounded-xl" value={f["start"] ? { from: f["start"], to: f["end"] || f["start"] } : null} onChange={(r) => setF((p) => ({ ...p, start: r.from, end: r.to }))} />
            </div>
          )}
          {!isAdvance && <div className="grid grid-cols-2 gap-3">
            {!isLeave && (
              <div className="space-y-1.5">
                <Label>التاريخ</Label>
                <Input type="date" required value={f["start"] ?? ""} onChange={set("start")} className="rounded-xl" />
              </div>
            )}
            {isLeave ? null : (
              <div className="space-y-1.5">
                <Label>المدة (دقيقة)</Label>
                <Input type="number" min={1} required value={f["minutes"] ?? ""} onChange={set("minutes")} className="rounded-xl" />
              </div>
            )}
          </div>}
          <div className="space-y-1.5">
            <Label>السبب</Label>
            <Input value={f["reason"] ?? ""} onChange={set("reason")} className="rounded-xl" />
          </div>
          {kind === "casual" && <p className="text-xs text-muted-foreground">العارضة: يومان متتاليان كحد أقصى و6 أيام سنوياً، وتُعتمد تلقائياً.</p>}
          {kind === "annual" && <p className="text-xs text-muted-foreground">رصيدك يتراكم 1.75 يوم شهرياً بعد 6 أشهر من التعيين، بحد يومين في الشهر. يمكن النزول بالسالب حتى يومين، وما زاد يُخصم من الراتب.</p>}
          <Button type="submit" className="rounded-xl" disabled={submit.isPending}>إرسال الطلب</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ icon: Icon, tone, tile, value, label, hint }: { icon: typeof Home; tone: string; tile: string; value: number; label: string; hint: string }) {
  return (
    <div className={`lift flex flex-col items-center rounded-3xl p-3.5 text-center ${tile}`}>
      <span className={`grid h-10 w-10 place-items-center rounded-2xl bg-card shadow-card ${tone}`}><Icon className="h-5 w-5" /></span>
      <span className="mt-2 text-xs font-semibold">{label}</span>
      <span className="num font-display text-2xl font-bold">{value.toLocaleString("ar-EG")}</span>
      <span className="num text-[10px] text-muted-foreground">{hint}</span>
    </div>
  );
}
