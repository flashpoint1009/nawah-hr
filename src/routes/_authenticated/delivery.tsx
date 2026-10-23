import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { FileSpreadsheet, Map as MapIcon, PackageCheck, Plus, Scale, ShieldCheck } from "lucide-react";
import { pageHead } from "@/lib/page-head";
import { PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { OrdersBoard } from "@/components/hr/delivery/OrdersBoard";
import { OrderFormDialog } from "@/components/hr/delivery/OrderFormDialog";
import { OrderImportDialog } from "@/components/hr/delivery/OrderImportDialog";
import { OrderDetailsSheet } from "@/components/hr/delivery/OrderDetailsSheet";
import { LiveMapPanel } from "@/components/hr/delivery/LiveMapPanel";
import { SettlementsPanel } from "@/components/hr/delivery/SettlementsPanel";
import { useMe } from "@/hooks/use-me";
import { useCouriers, useOrdersInRange, type DeliveryOrder } from "@/hooks/use-delivery";
import { cairoToday, type DateRange } from "@/lib/date-range";

const TABS = ["orders", "map", "settlements"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/delivery")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (TABS.includes(s["tab"] as Tab) ? { tab: s["tab"] as Tab } : {}),
  head: () => pageHead("لوحة التوصيل | نواة", "إدارة طلبات التوصيل وإسنادها للمناديب ومتابعة مواقعهم لحظيًا وتسوية النقدية والمديونية."),
  component: DeliveryPage,
});

function DeliveryPage() {
  const { data: me, isLoading } = useMe();
  const { tab = "orders" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const today = cairoToday();
  const [range, setRange] = useState<DateRange>({ from: today, to: today });
  const allowed = !!me?.isDispatcher;
  const couriers = useCouriers(allowed);
  const orders = useOrdersInRange(range.from, range.to);
  const [form, setForm] = useState<{ open: boolean; order: DeliveryOrder | null }>({ open: false, order: null });
  const [importOpen, setImportOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  if (isLoading) return <p className="text-muted-foreground">جارٍ التحميل…</p>;
  if (!allowed) {
    return (
      <div className="py-16 text-center">
        <ShieldCheck className="mx-auto mb-4 h-10 w-10 text-gold" />
        <h1 className="text-xl font-semibold">لوحة التوصيل متاحة لمسؤولي التوصيل ومدير الشركة</h1>
        <p className="mt-2 text-sm text-muted-foreground">اطلب من الموارد البشرية منحك دور «مسؤول التوصيل».</p>
      </div>
    );
  }
  const list = orders.data ?? [];
  const current = list.find((o) => o.id === openId) ?? null;
  const courierList = couriers.data ?? [];

  return (
    <>
      <PageHeader
        title="لوحة التوصيل"
        subtitle="الطلبات والإسناد والمتابعة الحية وتسوية النقدية في مكان واحد"
        action={<>
          <DateRangePicker value={range} onChange={setRange} />
          <Button variant="outline" onClick={() => setImportOpen(true)}><FileSpreadsheet className="h-4 w-4" /> استيراد Excel</Button>
          <Button onClick={() => setForm({ open: true, order: null })}><Plus className="h-4 w-4" /> طلب جديد</Button>
        </>}
      />
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v as Tab }, replace: true })} dir="rtl">
        <TabsList className="mb-5 h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
          <TabsTrigger value="orders" className="gap-2"><PackageCheck className="h-4 w-4" /> الطلبات</TabsTrigger>
          <TabsTrigger value="map" className="gap-2"><MapIcon className="h-4 w-4" /> الخريطة الحية</TabsTrigger>
          <TabsTrigger value="settlements" className="gap-2"><Scale className="h-4 w-4" /> التسويات والمديونية</TabsTrigger>
        </TabsList>
        <TabsContent value="orders"><OrdersBoard orders={list} couriers={courierList} loading={orders.isLoading} onOpen={(o) => setOpenId(o.id)} /></TabsContent>
        <TabsContent value="map"><LiveMapPanel couriers={courierList} orders={list} /></TabsContent>
        <TabsContent value="settlements"><SettlementsPanel couriers={courierList} /></TabsContent>
      </Tabs>

      <OrderFormDialog open={form.open} order={form.order} couriers={courierList} onOpenChange={(v) => setForm((f) => ({ ...f, open: v }))} />
      <OrderImportDialog open={importOpen} onOpenChange={setImportOpen} couriers={courierList} />
      {current && <OrderDetailsSheet order={current} couriers={courierList} onClose={() => setOpenId(null)} onEdit={(o) => { setOpenId(null); setForm({ open: true, order: o }); }} />}
    </>
  );
}
