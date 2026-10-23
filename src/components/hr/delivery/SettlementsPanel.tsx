import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HandCoins, PackageX, Truck, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { settlementDifference, settlementPreview } from "@/lib/delivery-rules";
import { DELIVERY_KEY, useSettlements, useUnsettled, type CourierRow } from "@/hooks/use-delivery";
import { money, timeAr } from "./StatusPill";

export function SettlementsPanel({ couriers }: { couriers: CourierRow[] }) {
  const unsettled = useUnsettled();
  const history = useSettlements();
  const [target, setTarget] = useState<CourierRow | null>(null);
  const previews = useMemo(() => new Map(couriers.map((c) => [c.id, settlementPreview((unsettled.data ?? []).filter((o) => o.courier_id === c.id))])), [couriers, unsettled.data]);
  const name = (id: string) => couriers.find((c) => c.id === id)?.full_name ?? "—";
  const totalCash = [...previews.values()].reduce((n, p) => n + p.expected, 0);
  const totalDebt = couriers.reduce((n, c) => n + Math.max(0, Number(c.balance)), 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi icon={HandCoins} label="نقدية مع المناديب الآن" value={`${money(totalCash)} ج.م`} />
        <Kpi icon={PackageX} label="مرتجعات لم تُستلم" value={[...previews.values()].reduce((n, p) => n + p.returnCount, 0).toLocaleString("ar-EG")} />
        <Kpi icon={Scale} label="مديونية المناديب (عجز سابق)" value={`${money(totalDebt)} ج.م`} tone={totalDebt > 0 ? "text-destructive" : ""} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {couriers.map((c) => {
          const p = previews.get(c.id)!;
          const balance = Number(c.balance);
          return (
            <Card key={c.id} className="p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-semibold"><Truck className="h-4 w-4 text-primary" /> {c.full_name}</h3>
                <span className="num text-xs text-muted-foreground">{c.employee_code}</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <Stat label="نقدية للتوريد" value={`${money(p.expected)} ج.م`} strong />
                <Stat label="تم تسليمه" value={p.deliveredCount.toLocaleString("ar-EG")} />
                <Stat label="مرتجع للاستلام" value={p.returnCount.toLocaleString("ar-EG")} />
                <Stat label="ما زال معه" value={p.stillOut.toLocaleString("ar-EG")} />
              </dl>
              <div className={`mt-3 rounded-xl p-2 text-center text-xs ${balance > 0 ? "bg-destructive/10 text-destructive" : balance < 0 ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                {balance > 0 ? `مديونية سابقة على المندوب: ${money(balance)} ج.م` : balance < 0 ? `رصيد زيادة للمندوب: ${money(-balance)} ج.م` : "لا توجد مديونية سابقة"}
              </div>
              <Button className="mt-4 w-full" disabled={p.deliveredCount + p.returnCount === 0} onClick={() => setTarget(c)}>تسوية واستلام النقدية</Button>
            </Card>
          );
        })}
        {!couriers.length && <p className="text-sm text-muted-foreground">لا يوجد مناديب توصيل بعد.</p>}
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="border-b p-4 text-sm font-semibold">سجل التسويات</div>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr><th className="p-3 text-start">التاريخ</th><th className="p-3 text-start">المندوب</th><th className="p-3 text-start">طلبات مسلّمة</th><th className="p-3 text-start">مرتجعات</th><th className="p-3 text-start">المطلوب</th><th className="p-3 text-start">المستلم</th><th className="p-3 text-start">الفرق</th><th className="p-3 text-start">ملاحظات</th></tr>
          </thead>
          <tbody>
            {(history.data ?? []).map((s) => {
              const diff = Number(s.difference);
              return (
                <tr key={s.id} className="border-t">
                  <td className="p-3 text-xs">{timeAr(s.created_at)}</td>
                  <td className="p-3">{name(s.courier_id)}</td>
                  <td className="num p-3">{s.orders_count.toLocaleString("ar-EG")}</td>
                  <td className="num p-3">{s.returned_count.toLocaleString("ar-EG")}</td>
                  <td className="num p-3">{money(s.expected_amount)}</td>
                  <td className="num p-3">{money(s.received_amount)}</td>
                  <td className={`num p-3 font-semibold ${diff > 0 ? "text-destructive" : diff < 0 ? "text-success" : ""}`}>{diff > 0 ? `عجز ${money(diff)}` : diff < 0 ? `زيادة ${money(-diff)}` : "مطابق"}</td>
                  <td className="p-3 text-xs text-muted-foreground">{s.notes ?? ""}</td>
                </tr>
              );
            })}
            {!history.data?.length && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">لا توجد تسويات بعد.</td></tr>}
          </tbody>
        </table>
      </Card>

      {target && <SettleDialog courier={target} expected={previews.get(target.id)?.expected ?? 0} returns={previews.get(target.id)?.returnCount ?? 0} onClose={() => setTarget(null)} />}
    </div>
  );
}

function SettleDialog({ courier, expected, returns, onClose }: { courier: CourierRow; expected: number; returns: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [received, setReceived] = useState(String(expected));
  const [notes, setNotes] = useState("");
  const amount = Number(received.replace(/[,،]/g, ""));
  const diff = Number.isFinite(amount) ? settlementDifference(expected, amount) : 0;
  const settle = useMutation({
    mutationFn: async () => {
      if (!Number.isFinite(amount) || amount < 0) throw new Error("المبلغ المستلم غير صحيح");
      if (diff !== 0 && !notes.trim()) throw new Error("اكتب سبب العجز أو الزيادة");
      const { error } = await supabase.rpc("dl_settle", { _courier: courier.id, _received: amount, _notes: notes });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تمت التسوية"); qc.invalidateQueries({ queryKey: DELIVERY_KEY }); onClose(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّرت التسوية"),
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader><DialogTitle>تسوية {courier.full_name}</DialogTitle></DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="المطلوب توريده" value={`${money(expected)} ج.م`} strong />
            <Stat label="مرتجعات ستُستلم" value={returns.toLocaleString("ar-EG")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dl-received">المبلغ المستلم فعليًا</Label>
            <Input id="dl-received" value={received} onChange={(e) => setReceived(e.target.value)} dir="ltr" inputMode="decimal" className="text-lg font-semibold" />
          </div>
          <p className={`rounded-xl p-3 text-center font-medium ${diff > 0 ? "bg-destructive/10 text-destructive" : diff < 0 ? "bg-success/10 text-success" : "bg-muted"}`}>
            {diff > 0 ? `عجز ${money(diff)} ج.م يُسجَّل مديونية على المندوب` : diff < 0 ? `زيادة ${money(-diff)} ج.م لصالح المندوب` : "المبلغ مطابق"}
          </p>
          <div className="space-y-2">
            <Label htmlFor="dl-settle-notes">ملاحظات</Label>
            <Textarea id="dl-settle-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
          </div>
          <Button className="w-full" size="lg" disabled={settle.isPending} onClick={() => settle.mutate()}>{settle.isPending ? "جارٍ التسوية…" : "تأكيد التسوية"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Kpi({ icon: Icon, label, value, tone = "" }: { icon: typeof Truck; label: string; value: string; tone?: string }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
      <div><div className="text-xs text-muted-foreground">{label}</div><div className={`num text-lg font-bold ${tone}`}>{value}</div></div>
    </Card>
  );
}
function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-secondary/60 p-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`num mt-0.5 ${strong ? "text-base font-bold text-primary" : "font-semibold"}`}>{value}</dd>
    </div>
  );
}
