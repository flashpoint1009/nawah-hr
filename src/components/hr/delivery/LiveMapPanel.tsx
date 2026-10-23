import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigation, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { isOnline, OPEN_STATUSES, STATUS_LABELS, type DeliveryStatus } from "@/lib/delivery-rules";
import { DELIVERY_KEY, type CourierRow, type DeliveryOrder } from "@/hooks/use-delivery";
import { money, timeAr } from "./StatusPill";

const LiveMapCanvas = lazy(() => import("./LiveMapCanvas"));

export function LiveMapPanel({ couriers, orders }: { couriers: CourierRow[]; orders: DeliveryOrder[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const now = Date.now();
  const trail = useQuery({
    queryKey: [...DELIVERY_KEY, "trail", selected],
    enabled: !!selected,
    refetchInterval: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 12 * 3600_000).toISOString();
      const { data, error } = await supabase.from("dl_location_pings").select("latitude,longitude,recorded_at")
        .eq("user_id", selected!).gte("recorded_at", since).order("recorded_at").limit(2000);
      if (error) throw error;
      return (data ?? []).map((p) => [p.latitude, p.longitude] as [number, number]);
    },
  });

  const mapCouriers = useMemo(() => couriers.filter((c) => c.last_lat != null && c.last_lng != null).map((c) => ({
    id: c.id, name: c.full_name, lat: c.last_lat!, lng: c.last_lng!, online: isOnline(c.last_seen, now), selected: c.id === selected,
  })), [couriers, selected, now]);
  const stops = useMemo(() => orders
    .filter((o) => o.latitude != null && o.longitude != null && OPEN_STATUSES.includes(o.status as DeliveryStatus) && (!selected || o.courier_id === selected))
    .map((o) => ({ id: o.id, lat: o.latitude!, lng: o.longitude!, status: o.status, label: `#${o.seq} ${o.customer_name} — ${STATUS_LABELS[o.status as DeliveryStatus]}` })), [orders, selected]);
  const onSelect = useCallback((id: string) => setSelected((s) => (s === id ? null : id)), []);
  const online = couriers.filter((c) => isOnline(c.last_seen, now)).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <Card className="relative h-[34rem] overflow-hidden p-0">
        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">جارٍ تحميل الخريطة…</div>}>
          <LiveMapCanvas couriers={mapCouriers} stops={stops} trail={selected ? trail.data ?? [] : []} onSelectCourier={onSelect} />
        </Suspense>
        <div className="pointer-events-none absolute bottom-3 start-3 z-[500] flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-card/95 px-3 py-1 shadow-card"><span className="me-1 inline-block h-2 w-2 rounded-full bg-primary" /> مندوب متصل</span>
          <span className="rounded-full bg-card/95 px-3 py-1 shadow-card"><span className="me-1 inline-block h-2 w-2 rounded-full bg-gold" /> طلب خرج للتوصيل</span>
          <span className="rounded-full bg-card/95 px-3 py-1 shadow-card"><span className="me-1 inline-block h-2 w-2 rounded-full bg-destructive" /> تعذّر</span>
        </div>
      </Card>
      <Card className="max-h-[34rem] overflow-y-auto p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold">المناديب</h3>
          <span className="text-xs text-muted-foreground">{online.toLocaleString("ar-EG")} متصل من {couriers.length.toLocaleString("ar-EG")}</span>
        </div>
        {!couriers.length && <p className="p-4 text-center text-sm text-muted-foreground">لا يوجد مناديب توصيل بعد.</p>}
        <ul className="space-y-1.5">
          {couriers.map((c) => {
            const on = isOnline(c.last_seen, now);
            return (
              <li key={c.id}>
                <button type="button" onClick={() => onSelect(c.id)}
                  className={`w-full rounded-xl border p-3 text-start transition-colors hover:bg-muted ${selected === c.id ? "border-primary bg-primary/5" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium"><span className={`h-2.5 w-2.5 rounded-full ${on ? "bg-success" : "bg-muted-foreground/40"}`} /> {c.full_name}</span>
                    <span className="num text-xs text-muted-foreground">{c.open_orders.toLocaleString("ar-EG")} مفتوح</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Navigation className="h-3 w-3" /> {c.last_seen ? timeAr(c.last_seen) : "لم يشارك موقعه"}</span>
                    <span className="flex items-center gap-1"><Wallet className="h-3 w-3" /> {money(c.cash_in_hand)}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted-foreground">يظهر موقع المندوب أثناء تفعيله «بدء العمل» وشاشة التوصيل مفتوحة على هاتفه. اضغط على مندوب لعرض مساره في آخر ١٢ ساعة.</p>
      </Card>
    </div>
  );
}
