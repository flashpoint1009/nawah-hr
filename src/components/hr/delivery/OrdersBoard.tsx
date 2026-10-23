import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, CircleDollarSign, PackageOpen, Search, Truck, TriangleAlert, UserPlus, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { canReassign, DELIVERY_STATUSES, STATUS_LABELS, summarizeOrders, westernDigits, type DeliveryStatus } from "@/lib/delivery-rules";
import { DELIVERY_KEY, type CourierRow, type DeliveryOrder } from "@/hooks/use-delivery";
import { StatusPill, money } from "./StatusPill";

const ALL = "__all";
const NONE = "__none";

type Props = { orders: DeliveryOrder[]; couriers: CourierRow[]; loading: boolean; onOpen: (o: DeliveryOrder) => void };

export function OrdersBoard({ orders, couriers, loading, onOpen }: Props) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>(ALL);
  const [courier, setCourier] = useState<string>(ALL);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkCourier, setBulkCourier] = useState<string>("");

  const summary = useMemo(() => summarizeOrders(orders), [orders]);
  const rows = useMemo(() => {
    const needle = westernDigits(q.trim().toLowerCase()).replace(/^#/, "");
    return orders.filter((o) =>
      (status === ALL || o.status === status) &&
      (courier === ALL || (courier === NONE ? !o.courier_id : o.courier_id === courier)) &&
      (!needle || [String(o.seq), o.ref ?? "", o.customer_name, o.phone, o.alt_phone ?? "", o.address, o.area ?? ""].some((v) => v.toLowerCase().includes(needle))));
  }, [orders, q, status, courier]);
  const name = (id: string | null) => couriers.find((c) => c.id === id)?.full_name ?? "—";
  const selected = rows.filter((r) => picked.has(r.id));
  const toggle = (id: string, v: boolean) => setPicked((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; });

  const bulk = useMutation({
    mutationFn: async (patch: { courier_id?: string | null; status?: DeliveryStatus }) => {
      const eligible = selected.filter((o) => (patch.courier_id !== undefined ? canReassign(o.status as DeliveryStatus) && !o.settlement_id : ["new", "assigned", "postponed"].includes(o.status)));
      if (!eligible.length) throw new Error("لا توجد طلبات مختارة يمكن تعديلها");
      const { error } = await supabase.from("dl_orders").update(patch).in("id", eligible.map((o) => o.id));
      if (error) throw error;
      return eligible.length;
    },
    onSuccess: (n) => { toast.success(`تم تحديث ${n.toLocaleString("ar-EG")} طلب`); setPicked(new Set()); qc.invalidateQueries({ queryKey: DELIVERY_KEY }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر التحديث"),
  });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={PackageOpen} label="إجمالي الطلبات" value={summary.total.toLocaleString("ar-EG")} />
        <Kpi icon={Truck} label="قيد التنفيذ" value={summary.open.toLocaleString("ar-EG")} />
        <Kpi icon={CheckCircle2} label="تم التسليم" value={summary.byStatus.delivered.toLocaleString("ar-EG")} tone="text-success" />
        <Kpi icon={TriangleAlert} label="تعذّر / مرتجع" value={(summary.byStatus.failed + summary.byStatus.returned).toLocaleString("ar-EG")} tone="text-destructive" />
        <Kpi icon={CircleDollarSign} label="محصّل / مطلوب" value={`${money(summary.collected)} / ${money(summary.expected)}`} />
        <Kpi icon={CheckCircle2} label="نسبة النجاح" value={summary.successRate == null ? "—" : `${summary.successRate.toLocaleString("ar-EG")}٪`} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Chip on={status === ALL} onClick={() => setStatus(ALL)} label="الكل" count={summary.total} />
        {DELIVERY_STATUSES.map((s) => summary.byStatus[s] > 0 && (
          <Chip key={s} on={status === s} onClick={() => setStatus(s)} label={STATUS_LABELS[s]} count={summary.byStatus[s]} />
        ))}
      </div>

      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث برقم الطلب أو الاسم أو الهاتف أو العنوان" className="ps-9" />
          </div>
          <Select value={courier} onValueChange={setCourier} dir="rtl">
            <SelectTrigger className="w-52" aria-label="تصفية بالمندوب"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل المناديب</SelectItem>
              <SelectItem value={NONE}>غير مُسند</SelectItem>
              {couriers.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-primary/5 p-3 text-sm">
            <span className="font-medium">{selected.length.toLocaleString("ar-EG")} طلب مختار</span>
            <Select value={bulkCourier} onValueChange={setBulkCourier} dir="rtl">
              <SelectTrigger className="h-8 w-52" aria-label="المندوب للإسناد الجماعي"><SelectValue placeholder="اختر المندوب" /></SelectTrigger>
              <SelectContent>{couriers.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" disabled={!bulkCourier || bulk.isPending} onClick={() => bulk.mutate({ courier_id: bulkCourier })}><UserPlus className="h-4 w-4" /> إسناد</Button>
            <Button size="sm" variant="outline" className="text-destructive" disabled={bulk.isPending} onClick={() => { if (confirm("إلغاء الطلبات المختارة؟")) bulk.mutate({ status: "cancelled" }); }}><XCircle className="h-4 w-4" /> إلغاء</Button>
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>مسح الاختيار</Button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="w-10 p-3"><Checkbox aria-label="اختيار الكل" checked={rows.length > 0 && selected.length === rows.length} onCheckedChange={(v) => setPicked(v ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
                <th className="p-3 text-start">الطلب</th>
                <th className="p-3 text-start">العميل</th>
                <th className="p-3 text-start">العنوان</th>
                <th className="p-3 text-start">التحصيل</th>
                <th className="p-3 text-start">المندوب</th>
                <th className="p-3 text-start">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 500).map((o) => (
                <tr key={o.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => onOpen(o)}>
                  <td className="p-3" onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`اختيار الطلب ${o.seq}`} checked={picked.has(o.id)} onCheckedChange={(v) => toggle(o.id, !!v)} /></td>
                  <td className="p-3"><div className="num font-semibold">#{o.seq}</div>{o.ref && <div className="text-xs text-muted-foreground" dir="ltr">{o.ref}</div>}</td>
                  <td className="p-3"><div className="font-medium">{o.customer_name}</div><div className="num text-xs text-muted-foreground" dir="ltr">{o.phone}</div></td>
                  <td className="max-w-64 p-3"><div className="truncate">{o.area ?? "—"}</div><div className="truncate text-xs text-muted-foreground">{o.address}</div></td>
                  <td className="num p-3">{money(o.cod_amount)}{o.collected_amount != null && Number(o.collected_amount) !== Number(o.cod_amount) && <div className="text-xs text-destructive">حُصّل {money(o.collected_amount)}</div>}</td>
                  <td className="p-3">{o.courier_id ? name(o.courier_id) : <span className="text-muted-foreground">غير مُسند</span>}</td>
                  <td className="p-3"><StatusPill status={o.status} />{o.settlement_id && <div className="mt-1 text-[11px] text-muted-foreground">تمت التسوية</div>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="p-10 text-center text-muted-foreground">{loading ? "جارٍ التحميل…" : "لا توجد طلبات في هذه الفترة — أضف طلبًا أو استورد ملف Excel."}</td></tr>}
            </tbody>
          </table>
          {rows.length > 500 && <p className="p-3 text-center text-xs text-muted-foreground">يعرض أول ٥٠٠ طلب — ضيّق البحث أو الفترة.</p>}
        </div>
      </Card>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tone = "" }: { icon: typeof Truck; label: string; value: string; tone?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-4 w-4 text-primary" /> {label}</div>
      <div className={`num mt-2 text-lg font-bold ${tone}`}>{value}</div>
    </Card>
  );
}
function Chip({ on, onClick, label, count }: { on: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}>
      {label} <span className="num opacity-75">{count.toLocaleString("ar-EG")}</span>
    </button>
  );
}
