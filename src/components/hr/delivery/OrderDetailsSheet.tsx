import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MapPin, MessageCircle, Pencil, Phone, Trash2, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { canReassign, mapsLink, nextStatuses, STATUS_LABELS, whatsappLink, type DeliveryStatus } from "@/lib/delivery-rules";
import { DELIVERY_KEY, proofUrl, useOrderEvents, type CourierRow, type DeliveryOrder } from "@/hooks/use-delivery";
import { StatusPill, money, timeAr } from "./StatusPill";
import { ACTION_LABELS, NEEDS_INPUT, StatusActionDialog } from "./StatusActionDialog";

type Props = { order: DeliveryOrder | null; couriers: CourierRow[]; onClose: () => void; onEdit: (o: DeliveryOrder) => void };

export function OrderDetailsSheet({ order, couriers, onClose, onEdit }: Props) {
  const qc = useQueryClient();
  const events = useOrderEvents(order?.id ?? null);
  const [action, setAction] = useState<DeliveryStatus | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    setPhoto(null);
    if (order?.proof_path) void proofUrl(order.proof_path).then(setPhoto);
  }, [order?.proof_path]);

  const update = useMutation({
    mutationFn: async (patch: Partial<DeliveryOrder>) => {
      const { error } = await supabase.from("dl_orders").update(patch).eq("id", order!.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم التحديث"); qc.invalidateQueries({ queryKey: DELIVERY_KEY }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر التحديث"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("dl_orders").delete().eq("id", order!.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حذف الطلب"); qc.invalidateQueries({ queryKey: DELIVERY_KEY }); onClose(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر الحذف"),
  });

  if (!order) return null;
  const status = order.status as DeliveryStatus;
  const settled = !!order.settlement_id;
  const closed = settled || status === "delivered" || status === "cancelled";
  const actions = settled ? [] : nextStatuses(status, "dispatcher").filter((s) => !(s === "assigned" && status === "new"));
  const courierName = (id: string | null) => couriers.find((c) => c.id === id)?.full_name ?? "—";

  return (
    <>
      <Sheet open onOpenChange={(v) => !v && onClose()}>
        <SheetContent side="left" dir="rtl" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader className="text-start">
            <SheetTitle className="flex items-center gap-3">طلب #{order.seq} <StatusPill status={order.status} /></SheetTitle>
            {order.ref && <p className="text-xs text-muted-foreground">رقم المتجر: <span dir="ltr">{order.ref}</span></p>}
          </SheetHeader>

          <div className="mt-5 space-y-5 text-sm">
            <section className="rounded-2xl border p-4">
              <h3 className="text-base font-semibold">{order.customer_name}</h3>
              <p className="mt-1 text-muted-foreground">{order.area ? `${order.area} — ` : ""}{order.address}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline"><a href={`tel:${order.phone}`}><Phone className="h-4 w-4" /> <span dir="ltr">{order.phone}</span></a></Button>
                <Button asChild size="sm" variant="outline"><a href={whatsappLink(order.phone)} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> واتساب</a></Button>
                <Button asChild size="sm" variant="outline"><a href={mapsLink(order)} target="_blank" rel="noreferrer"><MapPin className="h-4 w-4" /> {order.latitude != null ? "الموقع" : "بحث بالعنوان"}</a></Button>
              </div>
              {order.alt_phone && <p className="mt-2 text-xs text-muted-foreground">هاتف آخر: <a className="text-primary" href={`tel:${order.alt_phone}`} dir="ltr">{order.alt_phone}</a></p>}
              {order.notes && <p className="mt-3 rounded-xl bg-muted/60 p-2 text-xs">ملاحظات: {order.notes}</p>}
            </section>

            <section className="grid grid-cols-2 gap-3">
              <Info label="المطلوب تحصيله" value={`${money(order.cod_amount)} ج.م`} />
              <Info label="المحصّل" value={order.collected_amount != null ? `${money(order.collected_amount)} ج.م` : "—"} />
              <Info label="تاريخ التوصيل" value={order.scheduled_date} ltr />
              <Info label="التسوية" value={settled ? "تمت التسوية" : status === "delivered" ? "النقدية مع المندوب" : "—"} />
            </section>

            <section className="rounded-2xl border p-4">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">مندوب التوصيل</div>
              {canReassign(status) && !settled ? (
                <Select value={order.courier_id ?? "__none"} disabled={update.isPending} dir="rtl"
                  onValueChange={(v) => update.mutate({ courier_id: v === "__none" ? null : v })}>
                  <SelectTrigger aria-label="إسناد لمندوب"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">بدون مندوب</SelectItem>
                    {couriers.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name} · {c.employee_code}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : <p className="font-medium">{courierName(order.courier_id)}</p>}
            </section>

            {(order.fail_reason || order.courier_note || order.postponed_to) && (
              <section className="space-y-1 rounded-2xl bg-muted/50 p-4 text-xs">
                {order.fail_reason && <p>سبب التعذّر: <b>{order.fail_reason}</b></p>}
                {order.postponed_to && <p>مؤجل إلى: <b dir="ltr">{order.postponed_to}</b></p>}
                {order.courier_note && <p>ملاحظة المندوب: {order.courier_note}</p>}
              </section>
            )}

            {photo && <a href={photo} target="_blank" rel="noreferrer"><img src={photo} alt="صورة إثبات التسليم" className="max-h-64 w-full rounded-2xl border object-cover" /></a>}

            {actions.length > 0 && (
              <section className="flex flex-wrap gap-2">
                {actions.map((s) => (
                  <Button key={s} size="sm" variant={s === "cancelled" ? "outline" : "default"} disabled={update.isPending}
                    className={s === "cancelled" ? "text-destructive" : ""}
                    onClick={() => (NEEDS_INPUT.includes(s) ? setAction(s) : update.mutate({ status: s }))}>
                    {ACTION_LABELS[s] ?? STATUS_LABELS[s]}
                  </Button>
                ))}
              </section>
            )}

            <div className="flex flex-wrap gap-2 border-t pt-4">
              {!closed && <Button size="sm" variant="outline" onClick={() => onEdit(order)}><Pencil className="h-4 w-4" /> تعديل البيانات</Button>}
              {(status === "new" || status === "cancelled") && !settled && (
                <Button size="sm" variant="ghost" className="text-destructive" disabled={remove.isPending}
                  onClick={() => { if (confirm("حذف الطلب نهائيًا؟")) remove.mutate(); }}><Trash2 className="h-4 w-4" /> حذف</Button>
              )}
            </div>

            <section>
              <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Clock className="h-4 w-4" /> سجل الطلب</h4>
              <ol className="space-y-3 border-s-2 border-primary/20 ps-4">
                {(events.data ?? []).map((e) => (
                  <li key={e.id} className="relative">
                    <span className="absolute -start-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <div className="flex flex-wrap items-center gap-2"><StatusPill status={e.status} /><span className="text-xs text-muted-foreground">{timeAr(e.created_at)}</span></div>
                    <p className="mt-1 text-xs text-muted-foreground">{e.courier_id ? `المندوب: ${courierName(e.courier_id)}` : ""}{e.note ? ` · ${e.note}` : ""}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </SheetContent>
      </Sheet>
      <StatusActionDialog order={action ? order : null} to={action} onClose={() => setAction(null)}
        submit={(patch) => update.mutateAsync(patch)} />
    </>
  );
}

function Info({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="rounded-xl bg-secondary/60 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="num mt-1 font-semibold" dir={ltr ? "ltr" : undefined}>{value}</div>
    </div>
  );
}
