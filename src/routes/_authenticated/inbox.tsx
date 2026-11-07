import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, X, Plane, CalendarDays, Clock, HandCoins, Inbox } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useEmployees, useNameOf } from "@/hooks/use-hr-data";
import { filterSelectCls, ReportFiltersBar, useReportFilters } from "@/components/hr/ReportFilters";
import { employeeRowFilter } from "@/lib/report-filters";
import { CLEARANCE_STEPS, daysInclusive, nextClearanceStep } from "@/lib/leave-rules";
import { useSubscription } from "@/hooks/use-subscription";
import { requestFeature } from "@/lib/subscription-rules";
import { canDecideClearance } from "@/lib/role-rules";
import { requestCounts, type RequestCategory } from "@/lib/hr-workspace";
import { SecretPayField } from "@/components/hr/PayLock";

export const Route = createFileRoute("/_authenticated/inbox")({
  staticData: { sitemap: false },
  head: () => pageHead("مركز الطلبات والإجازات | نواة", "مركز موحد للإجازات والمأموريات والأذونات والإضافي والسلف ومسارات إخلاء الطرف في نواة."),
  component: InboxPage,
});

const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر", mission: "مأمورية" };
const REQ: Record<string, string> = { overtime: "عمل إضافي", permission: "إذن" };

type Item = {
  key: string;
  table: "hr_leave_requests" | "hr_requests" | "hr_advances";
  id: string;
  user_id: string;
  title: string;
  detail: string;
  status: string;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
  category: RequestCategory;
  amount?: number;
  installments?: number;
};

function useInbox() {
  return useQuery({
    queryKey: ["inbox"],
    queryFn: async () => {
      const [lv, rq, adv, clr, steps] = await Promise.all([
        supabase.from("hr_leave_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_advances").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_clearance_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_clearance_steps").select("*").order("step_order"),
      ]);
      for (const result of [lv, rq, adv, clr, steps]) if (result.error) throw result.error;
      const items: Item[] = [
        ...(lv.data ?? []).map((l) => ({
          key: "l" + l.id, table: "hr_leave_requests" as const, id: l.id, user_id: l.user_id,
          category: l.leave_type === "mission" ? "mission" as const : "leave" as const,
          title: `إجازة ${LEAVE[l.leave_type] ?? l.leave_type}`,
          detail: `${l.start_date} ← ${l.end_date} · ${l.days} يوم (مدفوع ${l.paid_days} / بدون أجر ${l.unpaid_days})`,
          status: l.status, decided_by: l.decided_by, decided_at: l.decided_at, created_at: l.created_at,
        })),
        ...(rq.data ?? []).map((r) => ({
          key: "r" + r.id, table: "hr_requests" as const, id: r.id, user_id: r.user_id,
          category: r.kind === "overtime" ? "overtime" as const : "permission" as const,
          title: REQ[r.kind] ?? r.kind, detail: `${r.request_date} · ${r.minutes} دقيقة${r.reason ? " · " + r.reason : ""}`,
          status: r.status, decided_by: r.decided_by, decided_at: r.decided_at, created_at: r.created_at,
        })),
        ...(adv.data ?? []).map((a) => ({
          key: "a" + a.id, table: "hr_advances" as const, id: a.id, user_id: a.user_id,
          category: "advance" as const, amount: Number(a.total_amount), installments: a.installments_count,
          title: "سلفة", detail: "",
          status: a.status, decided_by: null, decided_at: null, created_at: a.created_at,
        })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { items, clearances: clr.data ?? [], steps: steps.data ?? [] };
    },
  });
}

function InboxPage() {
  const subscription = useSubscription();
  const { data: me } = useMe();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useInbox();
  const uid = me?.user.id;
  const { data: emps } = useEmployees();
  const { filters, setFilters } = useReportFilters();
  const [kindFilter, setKindFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [category, setCategory] = useState<RequestCategory | "">("");
  const [tab, setTab] = useState("decide");

  const decide = useMutation({
    mutationFn: async ({ item, status }: { item: Item; status: "approved" | "rejected" }) => {
      const patch = item.table === "hr_advances" ? { status } : { status, decided_by: uid, decided_at: new Date().toISOString() };
      const { data, error } = await supabase.from(item.table).update(patch as never).eq("id", item.id).eq("status", "pending").select("id").single();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ القرار");
    },
    onSuccess: () => { toast.success("تم حفظ القرار"); qc.invalidateQueries({ queryKey: ["inbox"] }); qc.invalidateQueries({ queryKey: ["portal"] }); },
    onError: (e) => toast.error(e.message),
  });

  const decideStep = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase.from("hr_clearance_steps").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم"); qc.invalidateQueries({ queryKey: ["inbox"] }); },
    onError: (e) => toast.error(e.message),
  });

  const mine = data?.items.filter((i) => i.user_id === uid) ?? [];
  const directReports = new Set((emps ?? []).filter((e) => e.manager_id === uid).map((e) => e.id));
  const allToDecide = data?.items.filter((i) => i.user_id !== uid && (me?.isHr || (i.table !== "hr_advances" && directReports.has(i.user_id)))) ?? [];
  const keep = employeeRowFilter(emps ?? [], filters);
  const scoped = allToDecide.filter(i => keep(i.user_id));
  const counts = requestCounts(scoped);
  const toDecide = scoped.filter((i) => (!category || i.category === category) && (!kindFilter || i.title === kindFilter) && (!statusFilter || i.status === statusFilter));
  const kinds = [...new Set(allToDecide.map((i) => i.title))];
  const clearances = data?.clearances ?? [];

  const row = (i: Item, canDecide: boolean) => (
    <Card key={i.key} className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <div className="flex items-center gap-2">
          <span className="font-semibold">{i.title}</span>
          <StatusBadge status={i.status} />
        </div>
        <div className="mt-1 text-sm text-muted-foreground">{canDecide && <b className="text-foreground">{nameOf(i.user_id)} · </b>}{i.category === "advance" ? <><SecretPayField value={i.amount ?? 0} /> · {i.installments} أقساط</> : i.detail}</div>
        {i.decided_at && <div className="mt-1 text-xs text-muted-foreground">قرار: {nameOf(i.decided_by)} · <span dir="ltr">{i.decided_at.slice(0, 16).replace("T", " ")}</span></div>}
      </div>
      {canDecide && i.status === "pending" && (
        <div className="flex gap-2">
          <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ item: i, status: "approved" })}><Check className="h-4 w-4" /> اعتماد</Button>
          <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ item: i, status: "rejected" })}><X className="h-4 w-4" /> رفض</Button>
        </div>
      )}
    </Card>
  );

  return (
    <>
      <PageHeader title="مركز الطلبات والإجازات" pay={!!me?.isHr} />
      {isPending && <p className="mb-4 text-sm text-muted-foreground">جارٍ تحميل الطلبات…</p>}
      {isError && <p role="alert" className="mb-4 text-sm text-destructive">تعذر تحميل الطلبات. <Button variant="link" onClick={() => refetch()}>إعادة المحاولة</Button></p>}
      <section aria-label="طلبات بانتظار القرار" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { key: "", label: "كل المنتظر", icon: Inbox, count: scoped.filter(i => i.status === "pending").length },
          { key: "leave", label: "الإجازات", icon: CalendarDays, count: counts.leave },
          { key: "mission", label: "المأموريات", icon: Plane, count: counts.mission },
          { key: "permission", label: "الأذونات", icon: Clock, count: counts.permission },
          { key: "overtime", label: "العمل الإضافي", icon: Clock, count: counts.overtime },
          ...(me?.isHr && subscription.has("advances") ? [{ key: "advance", label: "السلف", icon: HandCoins, count: counts.advance }] : []),
        ].map((c, n) => <Button key={c.key} variant="outline" aria-pressed={category === c.key && statusFilter === "pending"} onClick={() => { setCategory(c.key as RequestCategory | ""); setKindFilter(""); setStatusFilter("pending"); setTab("decide"); }} className={`h-auto min-h-24 min-w-0 flex-col items-start gap-2 rounded-lg p-4 text-start ${category === c.key && statusFilter === "pending" ? "border-primary bg-secondary ring-1 ring-primary" : "bg-card"}`}><span className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">{c.label}<c.icon className={`h-4 w-4 ${n % 2 ? "text-gold" : "text-primary"}`} /></span><span className="num text-2xl font-bold">{isPending || isError ? "—" : c.count.toLocaleString("ar-EG")}</span></Button>)}
      </section>
      <Tabs value={tab} onValueChange={setTab} dir="rtl">
        <TabsList className="h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="decide">بانتظار قراري ({allToDecide.filter((i) => i.status === "pending").length.toLocaleString("ar-EG")})</TabsTrigger>
          <TabsTrigger value="mine">طلباتي</TabsTrigger>
          {subscription.has("clearance") && <TabsTrigger value="clearance">إخلاء الطرف</TabsTrigger>}
          <TabsTrigger value="new">طلب جديد</TabsTrigger>
        </TabsList>
        <TabsContent value="decide" className="mt-4 space-y-3">
          <ReportFiltersBar
            filters={filters}
            onChange={setFilters}
            extraCount={(kindFilter ? 1 : 0) + (statusFilter ? 1 : 0) + (category ? 1 : 0)}
            onReset={() => { setKindFilter(""); setStatusFilter(""); setCategory(""); }}
            resultCount={toDecide.length}
            totalCount={allToDecide.length}
            extra={
              <>
                <select className={filterSelectCls} value={kindFilter} onChange={(e) => { setKindFilter(e.target.value); setCategory(""); }} aria-label="نوع الطلب">
                  <option value="">كل أنواع الطلبات</option>
                  {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
                <select className={filterSelectCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="حالة الطلب">
                  <option value="">كل الحالات</option>
                  <option value="pending">قيد المراجعة</option>
                  <option value="approved">معتمد</option>
                  <option value="rejected">مرفوض</option>
                  <option value="disbursed">مصروفة</option>
                </select>
              </>
            }
          />
          {toDecide.map((i) => row(i, true))}
          {toDecide.length === 0 && <p className="text-sm text-muted-foreground">{allToDecide.length ? "لا توجد نتائج مطابقة للفلاتر." : "لا توجد طلبات."}</p>}
        </TabsContent>
        <TabsContent value="mine" className="mt-4 space-y-3">
          {mine.map((i) => row(i, false))}
          {mine.length === 0 && <p className="text-sm text-muted-foreground">لم تقدم أي طلب بعد.</p>}
        </TabsContent>
        <TabsContent value="clearance" className="mt-4 space-y-3">
          {clearances.map((c) => {
            const steps = (data?.steps ?? []).filter((s) => s.request_id === c.id);
            const next = nextClearanceStep(steps);
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">إخلاء طرف — {nameOf(c.user_id)}</span>
                  <StatusBadge status={c.status} />
                  <span className="text-xs text-muted-foreground">آخر يوم عمل: <span dir="ltr">{c.last_working_day}</span></span>
                </div>
                <ol className="mt-4 grid gap-2 sm:grid-cols-5">
                  {steps.map((s) => {
                    const label = CLEARANCE_STEPS.find((x) => x.key === s.step_key)?.label ?? s.step_key;
                    const active = s.status === "pending" && s.step_order === next && canDecideClearance(!!me?.isHr, directReports.has(c.user_id), c.user_id === uid, s.step_key, me?.roles ?? []);
                    return (
                      <li key={s.id} className={`rounded-md border p-3 text-sm ${active ? "border-gold bg-gold-soft" : ""}`}>
                        <div className="text-xs text-muted-foreground">{s.step_order}. {label}</div>
                        <div className="mt-1"><StatusBadge status={s.status} /></div>
                        {s.decided_by && <div className="mt-1 text-xs text-muted-foreground">{nameOf(s.decided_by)}</div>}
                        {active && (
                          <div className="mt-2 flex gap-1">
                            <Button size="sm" className="h-7 px-2" onClick={() => decideStep.mutate({ id: s.id, status: "approved" })}><Check className="h-3 w-3" /></Button>
                            <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => decideStep.mutate({ id: s.id, status: "rejected" })}><X className="h-3 w-3" /></Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Card>
            );
          })}
          {clearances.length === 0 && <p className="text-sm text-muted-foreground">لا توجد طلبات إخلاء طرف.</p>}
        </TabsContent>
        <TabsContent value="new" className="mt-4">
          <NewRequest />
        </TabsContent>
      </Tabs>
    </>
  );
}

function NewRequest() {
  const subscription = useSubscription();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [kind, setKind] = useState(subscription.has("leaves") ? "annual" : "mission");
  const [f, setF] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = useMutation({
    mutationFn: async () => {
      if (!subscription.has(requestFeature(kind))) throw new Error("نوع الطلب غير مشمول في الباقة");
      const uid = me?.user.id;
      const tenant_id = me?.profile?.tenant_id;
      if (!uid || !tenant_id || (kind !== "advance" && !f['start'])) throw new Error("راجع بيانات الطلب");
      const start = f['start'] ?? "";
      let res;
      if (["annual", "casual", "sick", "unpaid", "mission"].includes(kind)) {
        res = await supabase.from("hr_leave_requests").insert({ user_id: uid, tenant_id, leave_type: kind, start_date: start, end_date: f["end"] || start, reason: f["reason"] ?? null });
      } else if (kind === "overtime" || kind === "permission") {
        res = await supabase.from("hr_requests").insert({ user_id: uid, tenant_id, kind, request_date: start, minutes: Number(f["minutes"]), reason: f["reason"] ?? null });
      } else if (kind === "advance") {
        res = await supabase.from("hr_advances").insert({ user_id: uid, tenant_id, total_amount: Number(f["amount"]), installments_count: Number(f["count"] || 1) });
      } else {
        res = await supabase.from("hr_clearance_requests").insert({ user_id: uid, tenant_id, last_working_day: start, reason: f["reason"] ?? null });
      }
      if (res.error) throw res.error;
    },
    onSuccess: () => { toast.success(kind === "casual" ? "تم تسجيل الإجازة العارضة واعتمادها" : "تم إرسال الطلب"); setF({}); qc.invalidateQueries({ queryKey: ["inbox"] }); },
    onError: (e) => toast.error(e.message),
  });

  const isLeave = ["annual", "casual", "sick", "unpaid", "mission"].includes(kind);
  const days = isLeave && f["start"] && (f["end"] || f["start"]) ? daysInclusive(f["start"], f["end"] || f["start"]) : 0;

  return (
    <Card className="max-w-xl p-5">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>نوع الطلب</Label>
          <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(LEAVE).filter(([k]) => subscription.has(requestFeature(k))).map(([k, v]) => <option key={k} value={k}>{k === "mission" ? v : `إجازة ${v}`}</option>)}
            {subscription.has("overtime") && <option value="overtime">عمل إضافي</option>}
            <option value="permission">إذن</option>
            {subscription.has("advances") && <option value="advance">سلفة</option>}
            {subscription.has("clearance") && <option value="clearance">إخلاء طرف</option>}
          </select>
        </div>
        {kind !== "advance" && (isLeave ? (
          <div className="space-y-1.5">
            <Label>الفترة (من – إلى)</Label>
            <DateRangePicker presets={false} align="start" className="w-full" value={f["start"] ? { from: f["start"], to: f["end"] || f["start"] } : null} onChange={(r) => setF((p) => ({ ...p, start: r.from, end: r.to }))} />
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label>{kind === "clearance" ? "آخر يوم عمل" : "التاريخ"}</Label>
            <Input type="date" required value={f["start"] ?? ""} onChange={set("start")} />
          </div>
        ))}
        {(kind === "overtime" || kind === "permission") && (
          <div className="space-y-1.5"><Label>المدة (دقيقة)</Label><Input type="number" min={1} required value={f["minutes"] ?? ""} onChange={set("minutes")} /></div>
        )}
        {kind === "advance" && (
          <>
            <div className="space-y-1.5"><Label>المبلغ</Label><Input type="number" min={1} required value={f["amount"] ?? ""} onChange={set("amount")} /></div>
            <div className="space-y-1.5"><Label>عدد الأقساط</Label><Input type="number" min={1} max={24} required value={f["count"] ?? ""} onChange={set("count")} /></div>
          </>
        )}
        {kind !== "advance" && (
          <div className="space-y-1.5 sm:col-span-2"><Label>السبب</Label><Input value={f["reason"] ?? ""} onChange={set("reason")} /></div>
        )}
        {days > 0 && (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {days} يوم. {kind === "casual" ? "العارضة: يومان متتاليان كحد أقصى و6 أيام سنوياً، وتُعتمد تلقائياً." : kind === "annual" ? "الاعتيادية: 1.75 يوم شهرياً بعد 6 أشهر، داخل السنة الحالية فقط (الرصيد يتصفّر مع أول يناير)، بحد يومين شهرياً، وسالب حتى يومين ثم يُخصم من الراتب." : ""}
          </p>
        )}
        <Button type="submit" className="sm:col-span-2" disabled={submit.isPending}>إرسال</Button>
      </form>
    </Card>
  );
}
