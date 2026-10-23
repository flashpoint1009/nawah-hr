import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarDays, Check, Clock, FileText, Home, Truck, LayoutDashboard, LogOut, MapPin, Palmtree, Plus, Stethoscope, User, Users, X, Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { todayCairo } from "@/hooks/use-hr-data";
import { leaveBalances, monthHours, shiftMinutes, teamAbsentToday, teamPending } from "@/lib/portal-rules";
import { recordGpsPunch } from "@/lib/gps-attendance.functions";
import logo from "@/assets/nawah-logo.png";
import { useSubscription } from "@/hooks/use-subscription";
import { usePolicyFor } from "@/hooks/use-plan-policy";
import { requestFeature } from "@/lib/subscription-rules";

export const Route = createFileRoute("/_authenticated/m")({
  staticData: { sitemap: false },
  head: () => pageHead("بوابة الهاتف | نواة", "نواة — بوابة الهاتف لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: MobilePortal,
});

const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر", mission: "مأمورية" };
const fmtMin = (m: number) => `${Math.floor(m / 60)}س ${m % 60}د`;
const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—";

type Tab = "home" | "requests" | "team" | "me";

function MobilePortal() {
  const subscription = useSubscription();
  const { data: me } = useMe();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("home");
  const [askOpen, setAskOpen] = useState(false);
  const today = todayCairo();
  const ym = today.slice(0, 7);
  const uid = me?.user.id;

  const portal = useQuery({
    queryKey: ["portal", uid, ym],
    enabled: !!uid,
    queryFn: async () => {
      const [att, leaves, reqs, team, teamAtt, teamLeaves, teamReqs] = await Promise.all([
        supabase.from("hr_attendance").select("*").eq("user_id", uid!).gte("date", ym + "-01"),
        supabase.from("hr_leave_requests").select("*").eq("user_id", uid!).order("created_at", { ascending: false }),
        supabase.from("hr_requests").select("*").eq("user_id", uid!).order("created_at", { ascending: false }),
        supabase.from("profiles_access").select("*").eq("manager_id", uid!),
        supabase.from("hr_attendance").select("*").eq("date", today),
        supabase.from("hr_leave_requests").select("*").eq("status", "pending"),
        supabase.from("hr_requests").select("*").eq("status", "pending"),
      ]);
      return {
        att: att.data ?? [], leaves: leaves.data ?? [], reqs: reqs.data ?? [],
        team: team.data ?? [], teamAtt: teamAtt.data ?? [],
        teamLeaves: teamLeaves.data ?? [], teamReqs: teamReqs.data ?? [],
      };
    },
    refetchInterval: 60_000,
  });

  const { policyFor } = usePolicyFor();
  const policy = policyFor(me?.profile);
  const shifts = useQuery({
    queryKey: ["hr_shifts"],
    queryFn: async () => (await supabase.from("hr_shifts").select("*")).data ?? [],
  });

  const gpsEnabled = useQuery({
    queryKey: ["gps_attendance", me?.profile?.tenant_id],
    enabled: !!me?.profile?.tenant_id,
    queryFn: async () => {
      const { data } = await supabase.from("payroll_settings").select("gps_attendance_enabled").eq("tenant_id", me!.profile!.tenant_id!).maybeSingle();
      return data?.gps_attendance_enabled === true;
    },
  });
  const punch = useMutation({
    mutationFn: async () => {
      const pos = await new Promise<GeolocationPosition>((ok, fail) =>
        navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
      return recordGpsPunch({ data: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: pos.coords.accuracy } });
    },
    onSuccess: (r) => {
      toast.success(r.kind === "check_in" ? `تم تسجيل الحضور — ${r.site}` : `تم تسجيل الانصراف — ${r.site}`);
      qc.invalidateQueries({ queryKey: ["portal"] });
    },
    onError: (e) => toast.error(e.message.includes("denied") || e.message.includes("permission") ? "اسمح بالوصول للموقع من إعدادات المتصفح" : e.message),
  });

  const d = portal.data;
  const myShift = shifts.data?.find((s) => s.id === me?.profile?.shift_id);
  const shiftMin = myShift ? shiftMinutes(myShift.start_time, myShift.end_time, myShift.is_overnight) : 8 * 60;
  const hours = useMemo(() => monthHours(d?.att ?? [], shiftMin, ym, today, policy.weekend_days), [d, shiftMin, ym, today, policy.weekend_days]);
  const balances = useMemo(
    () => leaveBalances(me?.profile?.hire_date ?? today, d?.leaves ?? [], today, policy),
    [me, d, today, policy],
  );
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
      const { error } = await supabase.from(table).update({ status, decided_by: uid ?? null, decided_at: new Date().toISOString() }).eq("id", item.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم"); qc.invalidateQueries({ queryKey: ["portal"] }); },
    onError: (e) => toast.error(e.message),
  });

  const tabs: { key: Tab; label: string; icon: typeof Home }[] = [
    { key: "home", label: "الرئيسية", icon: Home },
    { key: "requests", label: "طلباتي", icon: FileText },
    ...(isManager ? [{ key: "team" as Tab, label: "فريقي", icon: Users }] : []),
    { key: "me", label: "ملفي", icon: User },
  ];

  return (
    <div className="mx-auto max-w-md pb-24">
      {/* Charcoal brand header */}
      <div className="bg-hero -mx-6 mb-5 rounded-b-3xl px-6 pb-6 pt-6 text-primary-foreground md:-mx-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="شعار نواة" width={240} height={100} className="h-12 w-28 rounded-md bg-card object-contain p-2" />
          </div>
          <span className="num text-xs opacity-70" dir="ltr">{today}</span>
        </div>
        <h1 className="mt-4 font-display text-xl font-bold">أهلاً، {me?.profile?.full_name ?? "…"}</h1>
        <p className="mt-0.5 text-sm opacity-75">{me?.profile?.job_title ?? "بوابة الموظف"}</p>
      </div>

      {tab === "home" && (
        <div className="space-y-4">
          {me?.isCourier && subscription.has("courier") && (
            <Link to="/courier" className="flex items-center justify-between rounded-2xl border border-primary/40 bg-primary/5 p-4 shadow-card">
              <span className="flex items-center gap-3"><Truck className="h-6 w-6 text-primary" /><span><span className="block font-semibold">مهامي في التوصيل</span><span className="text-xs text-muted-foreground">الطلبات والتسليم والتحصيل</span></span></span>
              <span className="text-primary">←</span>
            </Link>
          )}
          {/* Today card */}
          <div className="rounded-2xl border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-gold" /> حضور اليوم</h2>
              {todayRow && <StatusBadge status={todayRow.status === "present" ? "approved" : todayRow.status === "late" ? "pending" : "rejected"} />}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-secondary p-3">
                <div className="text-xs text-muted-foreground">تسجيل الدخول</div>
                <div className="num mt-1 font-display text-lg font-bold" dir="ltr">{fmtTime(todayRow?.check_in_at ?? null)}</div>
              </div>
              <div className="rounded-xl bg-secondary p-3">
                <div className="text-xs text-muted-foreground">تسجيل الخروج</div>
                <div className="num mt-1 font-display text-lg font-bold" dir="ltr">{fmtTime(todayRow?.check_out_at ?? null)}</div>
              </div>
            </div>
            {todayRow && todayRow.late_minutes > 0 && (
              <p className="mt-3 text-center text-xs text-gold">تأخير اليوم: {todayRow.late_minutes} دقيقة</p>
            )}
            {gpsEnabled.data === true && (
              <Button
                className="mt-4 w-full rounded-xl"
                disabled={punch.isPending || (!!todayRow?.check_in_at && !!todayRow?.check_out_at)}
                onClick={() => punch.mutate()}
              >
                <MapPin className="h-4 w-4" />
                {punch.isPending ? "جارٍ تحديد موقعك…" : !todayRow?.check_in_at ? "تسجيل الحضور بالموقع" : !todayRow?.check_out_at ? "تسجيل الانصراف بالموقع" : "تم تسجيل حضور اليوم"}
              </Button>
            )}
          </div>

          {/* Month hours progress */}
          <div className="rounded-2xl border bg-card p-5 shadow-card">
            <div className="flex items-center justify-between text-sm">
              <h2 className="flex items-center gap-2 font-semibold"><Zap className="h-4 w-4 text-gold" /> ساعات الشهر</h2>
              <span className="num font-display text-lg font-bold text-primary">{hours.pct}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${hours.pct}%` }} />
            </div>
            <div className="num mt-2 flex justify-between text-xs text-muted-foreground">
              <span>عملت: {fmtMin(hours.worked)}</span>
              <span>المطلوب: {fmtMin(hours.required)}</span>
            </div>
          </div>

          {/* Leave balances */}
          {subscription.has("leaves") && <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border bg-card p-4 text-center shadow-card">
              <Palmtree className="mx-auto h-5 w-5 text-gold" />
              <div className="num mt-2 font-display text-2xl font-bold text-primary">{balances.annual.remaining}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">اعتيادية متبقية</div>
            </div>
            <div className="rounded-2xl border bg-card p-4 text-center shadow-card">
              <CalendarDays className="mx-auto h-5 w-5 text-gold" />
              <div className="num mt-2 font-display text-2xl font-bold text-primary">{balances.casual.remaining}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">عارضة متبقية</div>
            </div>
            <div className="rounded-2xl border bg-card p-4 text-center shadow-card">
              <Stethoscope className="mx-auto h-5 w-5 text-gold" />
              <div className="num mt-2 font-display text-2xl font-bold text-primary">{balances.sick.used}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">مرضية مستخدمة</div>
            </div>
          </div>}
        </div>
      )}

      {tab === "requests" && (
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
          }))].map((i) => (
            <div key={i.key} className="flex items-center justify-between rounded-2xl border bg-card p-4 shadow-card">
              <div>
                <div className="text-sm font-semibold">{i.title}</div>
                <div className="num mt-0.5 text-xs text-muted-foreground" dir="ltr">{i.detail}</div>
              </div>
              <StatusBadge status={i.status} />
            </div>
          ))}
          {(d?.leaves.length ?? 0) + (d?.reqs.length ?? 0) === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">لم تقدم أي طلب بعد — اضغط + لطلب جديد.</p>
          )}
        </div>
      )}

      {tab === "team" && isManager && (
        <div className="space-y-4">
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
                  <Button size="sm" className="flex-1" onClick={() => decide.mutate({ item: i, status: "approved" })}>
                    <Check className="h-4 w-4" /> اعتماد
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => decide.mutate({ item: i, status: "rejected" })}>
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

      {tab === "me" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-5 text-center shadow-card">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-hero font-display text-2xl font-bold text-primary-foreground">
              {me?.profile?.full_name?.slice(0, 1) ?? "؟"}
            </div>
            <div className="mt-3 font-display text-lg font-bold">{me?.profile?.full_name}</div>
            <div className="text-sm text-muted-foreground">{me?.profile?.job_title}</div>
            <div className="num mt-1 text-xs text-muted-foreground" dir="ltr">{me?.profile?.employee_code}</div>
          </div>
          <Link
            to="/dashboard"
            className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-4 text-sm font-medium shadow-card hover:border-gold"
          >
            <LayoutDashboard className="h-4 w-4 text-gold" /> فتح التطبيق الكامل
          </Link>
          <button
            onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth" }); }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border bg-card p-4 text-sm font-medium text-destructive shadow-card"
          >
            <LogOut className="h-4 w-4" /> تسجيل الخروج
          </button>
        </div>
      )}

      {/* FAB — new request */}
      <button
        onClick={() => setAskOpen(true)}
        aria-label="طلب جديد"
        className="fixed bottom-20 left-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-gold text-gold-foreground shadow-gold transition-transform hover:scale-105"
      >
        <Plus className="h-6 w-6" />
      </button>
      <QuickRequest open={askOpen} onClose={() => setAskOpen(false)} />

      {/* Bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-md">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                tab === t.key ? "text-gold" : "text-muted-foreground"
              }`}
            >
              <t.icon className="h-5 w-5" />
              {t.label}
            </button>
          ))}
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
      if (!subscription.has(requestFeature(kind))) throw new Error("نوع الطلب غير مشمول في الباقة");
      const uid = me?.user.id;
      const tenant_id = me?.profile?.tenant_id;
      const start = f['start'];
      if (!uid || !tenant_id || !start) throw new Error("راجع بيانات الطلب");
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
              {subscription.has("leaves") && <><option value="annual">إجازة اعتيادية</option><option value="casual">إجازة عارضة</option><option value="sick">إجازة مرضية</option></>}
              {subscription.has("missions") && <option value="mission">مأمورية</option>}
              {subscription.has("overtime") && <option value="overtime">عمل إضافي</option>}
              <option value="permission">إذن</option>
            </select>
          </div>
          {isLeave && (
            <div className="space-y-1.5">
              <Label>الفترة (من – إلى)</Label>
              <DateRangePicker presets={false} align="center" className="w-full rounded-xl" value={f["start"] ? { from: f["start"], to: f["end"] || f["start"] } : null} onChange={(r) => setF((p) => ({ ...p, start: r.from, end: r.to }))} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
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
          </div>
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
