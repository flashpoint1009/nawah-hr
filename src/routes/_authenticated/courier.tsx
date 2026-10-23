import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CloudOff, LocateFixed, MapPin, MessageCircle, Navigation, Phone, RotateCcw, ShieldCheck, Truck, Wallet } from "lucide-react";
import { pageHead } from "@/lib/page-head";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { StatusPill, money } from "@/components/hr/delivery/StatusPill";
import { ACTION_LABELS, NEEDS_INPUT, StatusActionDialog } from "@/components/hr/delivery/StatusActionDialog";
import { useMe } from "@/hooks/use-me";
import { useCouriers, useCourierOutbox, useCourierTracking, useMyDeliveries, type CourierPatch, type DeliveryOrder } from "@/hooks/use-delivery";
import { mapsLink, nextStatuses, orderByNearest, settlementPreview, whatsappLink, type DeliveryStatus } from "@/lib/delivery-rules";
import { cairoToday } from "@/lib/date-range";
import logo from "@/assets/nawah-logo.png";

export const Route = createFileRoute("/_authenticated/courier")({
  staticData: { sitemap: false },
  head: () => pageHead("مهامي في التوصيل | نواة", "شاشة مندوب التوصيل: طلبات اليوم، الاتصال بالعميل، الخريطة، تسجيل التسليم والتحصيل والتأجيل."),
  component: CourierPage,
});

type View = "now" | "later" | "done";

function CourierPage() {
  const { data: me, isLoading } = useMe();
  const uid = me?.user.id;
  const today = cairoToday();
  const mine = useMyDeliveries(me?.isCourier ? uid : undefined);
  const self = useCouriers(!!me?.isCourier);
  const outbox = useCourierOutbox(uid);
  const tracking = useCourierTracking(uid);
  const [view, setView] = useState<View>("now");
  const [nearest, setNearest] = useState(false);
  const [action, setAction] = useState<{ order: DeliveryOrder; to: DeliveryStatus } | null>(null);

  const orders = mine.data ?? [];
  const groups = useMemo(() => {
    const now = orders.filter((o) => ["assigned", "out_for_delivery", "failed"].includes(o.status) || (o.status === "postponed" && o.scheduled_date <= today));
    const later = orders.filter((o) => o.status === "postponed" && o.scheduled_date > today);
    const done = orders.filter((o) => o.status === "delivered" || o.status === "returned");
    return { now, later, done };
  }, [orders, today]);
  const cash = settlementPreview(orders);
  const me2 = self.data?.find((c) => c.id === uid);
  const balance = Number(me2?.balance ?? 0);

  if (isLoading) return <p className="text-muted-foreground">جارٍ التحميل…</p>;
  if (!me?.isCourier) {
    return (
      <div className="py-16 text-center">
        <ShieldCheck className="mx-auto mb-4 h-10 w-10 text-gold" />
        <h1 className="text-xl font-semibold">هذه الشاشة لمناديب التوصيل</h1>
        <p className="mt-2 text-sm text-muted-foreground">اطلب من الموارد البشرية منحك دور «مندوب توصيل».</p>
      </div>
    );
  }

  const list = view === "now" ? (nearest ? orderByNearest(groups.now, tracking.position) : groups.now) : groups[view];

  async function apply(order: DeliveryOrder, patch: CourierPatch) {
    const fix = await tracking.currentFix();
    const full = fix ? { ...patch, last_lat: fix.lat, last_lng: fix.lng } : patch;
    const result = await outbox.send(order.id, full);
    toast.success(result === "queued" ? "محفوظ على الهاتف — سيُرسل تلقائيًا عند عودة الإنترنت" : "تم التحديث");
  }
  function start(order: DeliveryOrder, to: DeliveryStatus) {
    if (NEEDS_INPUT.includes(to)) setAction({ order, to });
    else void apply(order, { status: to }).catch((e: unknown) => toast.error(e instanceof Error ? e.message : "تعذّر التحديث"));
  }

  return (
    <div className="mx-auto max-w-md pb-24">
      <div className="bg-hero -mx-4 -mt-4 mb-4 rounded-b-3xl px-5 pb-5 pt-5 text-primary-foreground md:-mx-8 md:-mt-8">
        <div className="flex items-center justify-between">
          <img src={logo} alt="شعار نواة" width={240} height={100} className="h-10 w-24 rounded-md bg-card object-contain p-1.5" />
          <span className="num text-xs opacity-75" dir="ltr">{today}</span>
        </div>
        <h1 className="mt-3 font-display text-xl font-bold">أهلاً، {me.profile?.full_name ?? ""}</h1>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Hero label="مهام الآن" value={groups.now.length.toLocaleString("ar-EG")} />
          <Hero label="تم تسليمه" value={cash.deliveredCount.toLocaleString("ar-EG")} />
          <Hero label="النقدية معك" value={money(cash.expected)} />
        </div>
        <label className="mt-4 flex items-center justify-between rounded-2xl bg-card/10 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            <LocateFixed className="h-4 w-4" />
            {tracking.onDuty ? (tracking.state === "on" ? "في العمل — موقعك ظاهر للمشرف" : tracking.state === "denied" ? "اسمح بالموقع من إعدادات المتصفح" : "جارٍ تحديد موقعك…") : "بدء العمل ومشاركة الموقع"}
          </span>
          <Switch checked={tracking.onDuty} onCheckedChange={tracking.toggle} aria-label="بدء العمل ومشاركة الموقع" />
        </label>
      </div>

      {(!outbox.online || outbox.queue.length > 0) && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-gold/40 bg-gold-soft p-3 text-sm">
          <span className="flex items-center gap-2"><CloudOff className="h-4 w-4" /> {outbox.online ? "جارٍ إرسال التحديثات المحفوظة" : "لا يوجد إنترنت — التحديثات تُحفظ على الهاتف"} ({outbox.queue.length.toLocaleString("ar-EG")})</span>
          {outbox.online && <Button size="sm" variant="outline" onClick={() => void outbox.flush()}><RotateCcw className="h-4 w-4" /></Button>}
        </div>
      )}
      {balance > 0 && <p className="mb-3 rounded-2xl bg-destructive/10 p-3 text-center text-sm text-destructive"><Wallet className="me-1 inline h-4 w-4" /> مديونية سابقة عليك: {money(balance)} ج.م</p>}

      <div className="mb-3 flex items-center gap-1 rounded-2xl bg-muted/60 p-1">
        {([["now", "الآن", groups.now.length], ["later", "مؤجلة لاحقًا", groups.later.length], ["done", "منتهية", groups.done.length]] as const).map(([k, label, n]) => (
          <button key={k} type="button" onClick={() => setView(k)} className={`flex-1 rounded-xl py-2 text-sm font-medium ${view === k ? "bg-card shadow-card" : "text-muted-foreground"}`}>
            {label} <span className="num text-xs opacity-70">{n.toLocaleString("ar-EG")}</span>
          </button>
        ))}
      </div>
      {view === "now" && groups.now.length > 1 && (
        <button type="button" onClick={() => setNearest((v) => !v)} className={`mb-3 flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-sm ${nearest ? "border-primary bg-primary/5 text-primary" : ""}`}>
          <Navigation className="h-4 w-4" /> {nearest ? "مرتبة حسب الأقرب لك" : "رتّب حسب الأقرب لموقعي"}
        </button>
      )}

      <div className="space-y-3">
        {list.map((o) => <OrderCard key={o.id} order={o} today={today} onAction={(to) => start(o, to)} />)}
        {!list.length && (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            <Truck className="mx-auto mb-3 h-8 w-8 opacity-40" />
            {mine.isLoading ? "جارٍ التحميل…" : view === "now" ? "لا توجد مهام الآن" : "لا شيء هنا"}
          </div>
        )}
      </div>

      <StatusActionDialog order={action?.order ?? null} to={action?.to ?? null} allowPhoto onClose={() => setAction(null)}
        submit={(patch) => apply(action!.order, patch)} />
    </div>
  );
}

function OrderCard({ order, today, onAction }: { order: DeliveryOrder; today: string; onAction: (to: DeliveryStatus) => void }) {
  const status = order.status as DeliveryStatus;
  const actions = nextStatuses(status, "courier");
  const due = order.status === "postponed" && order.scheduled_date <= today;
  return (
    <article className={`rounded-2xl border bg-card p-4 shadow-card ${status === "out_for_delivery" ? "border-primary/50" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2"><span className="num text-xs text-muted-foreground">#{order.seq}</span><StatusPill status={order.status} />{due && <span className="text-[11px] text-gold">موعده اليوم</span>}</div>
          <h3 className="mt-1.5 text-base font-semibold">{order.customer_name}</h3>
        </div>
        <div className="text-end">
          <div className="text-[11px] text-muted-foreground">التحصيل</div>
          <div className="num text-lg font-bold text-primary">{money(order.cod_amount)}</div>
        </div>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {order.area ? `${order.area} — ` : ""}{order.address}</p>
      {order.notes && <p className="mt-2 rounded-xl bg-muted/60 p-2 text-xs">{order.notes}</p>}
      {order.fail_reason && status === "failed" && <p className="mt-2 text-xs text-destructive">آخر محاولة: {order.fail_reason}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button asChild variant="outline" size="sm"><a href={`tel:${order.phone}`}><Phone className="h-4 w-4" /> اتصال</a></Button>
        <Button asChild variant="outline" size="sm"><a href={whatsappLink(order.phone)} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> واتساب</a></Button>
        <Button asChild variant="outline" size="sm"><a href={mapsLink(order)} target="_blank" rel="noreferrer"><Navigation className="h-4 w-4" /> الخريطة</a></Button>
      </div>
      {actions.length > 0 && (
        <div className={`mt-2 grid gap-2 ${actions.length === 3 ? "grid-cols-3" : "grid-cols-1"}`}>
          {actions.map((to) => (
            <Button key={to} size={actions.length === 1 ? "lg" : "sm"}
              variant={to === "delivered" || actions.length === 1 ? "default" : to === "failed" ? "outline" : "secondary"}
              className={to === "failed" ? "text-destructive" : ""}
              onClick={() => onAction(to)}>
              {to === "out_for_delivery" && status !== "assigned" ? "إعادة المحاولة" : to === "out_for_delivery" ? "استلمت الطلب — بدء التوصيل" : ACTION_LABELS[to]}
            </Button>
          ))}
        </div>
      )}
      {status === "delivered" && <p className="mt-3 text-center text-xs text-success">تم التسليم · حُصّل {money(order.collected_amount)} ج.م — سلّمها في التسوية</p>}
      {status === "returned" && <p className="mt-3 text-center text-xs text-muted-foreground">تم استلام المرتجع</p>}
    </article>
  );
}

function Hero({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card/10 p-2.5">
      <div className="num text-lg font-bold">{value}</div>
      <div className="text-[11px] opacity-75">{label}</div>
    </div>
  );
}
