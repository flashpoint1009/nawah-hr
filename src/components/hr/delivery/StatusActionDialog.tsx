import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Camera } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FAIL_REASONS, validateStatusUpdate, type DeliveryStatus } from "@/lib/delivery-rules";
import { cairoToday } from "@/lib/date-range";
import { uploadProof, type CourierPatch, type DeliveryOrder } from "@/hooks/use-delivery";
import { money } from "./StatusPill";

/** Statuses that need extra input before they can be saved. */
export const NEEDS_INPUT: DeliveryStatus[] = ["delivered", "postponed", "failed"];

export const ACTION_LABELS: Partial<Record<DeliveryStatus, string>> = {
  new: "إلغاء الإسناد",
  assigned: "إعادة الإسناد لنفس المندوب",
  out_for_delivery: "خرج للتوصيل",
  delivered: "تم التسليم",
  postponed: "تأجيل",
  failed: "تعذّر التسليم",
  returned: "استلام المرتجع",
  cancelled: "إلغاء الطلب",
};

type Props = {
  order: DeliveryOrder | null;
  to: DeliveryStatus | null;
  allowPhoto?: boolean;
  onClose: () => void;
  submit: (patch: CourierPatch) => Promise<unknown>;
};

export function StatusActionDialog({ order, to, allowPhoto = false, onClose, submit }: Props) {
  const today = cairoToday();
  const [collected, setCollected] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<string>("");
  const [date, setDate] = useState(today);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!order) return;
    setCollected(String(order.cod_amount));
    setNote(""); setReason(""); setPhoto(null);
    const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
    setDate(tomorrow);
  }, [order, to, today]);

  if (!order || !to) return null;
  const cod = Number(order.cod_amount);
  const amount = collected.trim() === "" ? null : Number(collected.replace(/[,،]/g, ""));

  async function save() {
    const err = validateStatusUpdate({ to: to!, cod, collected: amount, note, failReason: reason, postponedTo: date, today });
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      const patch: CourierPatch = { status: to!, courier_note: note.trim() || null };
      if (to === "delivered") patch.collected_amount = amount;
      if (to === "failed") patch.fail_reason = reason;
      if (to === "postponed") patch.postponed_to = date;
      if (photo && navigator.onLine) patch.proof_path = await uploadProof(order!, photo);
      await submit(patch);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md" dir="rtl">
        <DialogHeader><DialogTitle>{ACTION_LABELS[to]} — طلب #{order.seq}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{order.customer_name} · المطلوب تحصيله <b className="num text-foreground">{money(cod)}</b> ج.م</p>
          {to === "delivered" && (
            <div className="space-y-2">
              <Label htmlFor="dl-collected">المبلغ المحصّل فعلًا</Label>
              <Input id="dl-collected" value={collected} onChange={(e) => setCollected(e.target.value)} dir="ltr" inputMode="decimal" className="text-lg font-semibold" />
              {amount != null && amount !== cod && <p className="text-xs text-destructive">المبلغ مختلف عن المطلوب — اكتب السبب في الملاحظة.</p>}
            </div>
          )}
          {to === "failed" && (
            <div className="space-y-2">
              <Label>سبب تعذّر التسليم</Label>
              <Select value={reason} onValueChange={setReason} dir="rtl">
                <SelectTrigger aria-label="سبب تعذّر التسليم"><SelectValue placeholder="اختر السبب" /></SelectTrigger>
                <SelectContent>{FAIL_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {to === "postponed" && (
            <div className="space-y-2">
              <Label htmlFor="dl-postpone">الموعد الجديد المتفق عليه</Label>
              <Input id="dl-postpone" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} dir="ltr" />
            </div>
          )}
          {to === "delivered" && allowPhoto && (
            <div className="space-y-2">
              <Label htmlFor="dl-photo" className="flex items-center gap-1"><Camera className="h-4 w-4" /> صورة إثبات التسليم (اختياري)</Label>
              <Input id="dl-photo" type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="dl-note">ملاحظة</Label>
            <Textarea id="dl-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </div>
          <Button className="w-full" size="lg" disabled={busy} onClick={save}>{busy ? "جارٍ الحفظ…" : `تأكيد: ${ACTION_LABELS[to]}`}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
