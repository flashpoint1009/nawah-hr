import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { normalizePhone, parseAmount, parseLocation } from "@/lib/delivery-rules";
import { cairoToday } from "@/lib/date-range";
import { DELIVERY_KEY, type CourierRow, type DeliveryOrder } from "@/hooks/use-delivery";

type Props = { open: boolean; onOpenChange: (v: boolean) => void; couriers: CourierRow[]; order?: DeliveryOrder | null };

const NONE = "__none";

export function OrderFormDialog({ open, onOpenChange, couriers, order }: Props) {
  const qc = useQueryClient();
  const editing = !!order;
  const [courier, setCourier] = useState<string>(NONE);
  useEffect(() => { if (open) setCourier(order?.courier_id ?? NONE); }, [open, order]);

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const get = (k: string) => String(form.get(k) ?? "").trim();
      const phone = normalizePhone(get("phone"));
      if (!get("customer_name")) throw new Error("اكتب اسم العميل");
      if (!phone) throw new Error("رقم الهاتف غير صحيح");
      const alt = get("alt_phone") ? normalizePhone(get("alt_phone")) : null;
      if (get("alt_phone") && !alt) throw new Error("رقم الهاتف الآخر غير صحيح");
      const loc = get("location") ? parseLocation(get("location")) : null;
      if (get("location") && !loc) throw new Error("الموقع غير مفهوم — الصق رابط خرائط جوجل أو إحداثيات مثل 30.05, 31.33");
      const amount = parseAmount(get("cod_amount"));
      if (amount == null || amount < 0) throw new Error("مبلغ التحصيل غير صحيح");
      const address = get("address") || (loc ? "حسب الموقع على الخريطة" : "");
      if (!address) throw new Error("اكتب العنوان أو الصق الموقع");
      const row = {
        ref: get("ref") || null, customer_name: get("customer_name"), phone, alt_phone: alt,
        address, area: get("area") || null, latitude: loc?.lat ?? null, longitude: loc?.lng ?? null,
        cod_amount: amount, notes: get("notes") || null, scheduled_date: get("scheduled_date") || cairoToday(),
      };
      const courierId = courier === NONE ? null : courier;
      if (editing) {
        const patch = order!.courier_id === courierId ? row : { ...row, courier_id: courierId };
        const { error } = await supabase.from("dl_orders").update(patch).eq("id", order!.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("dl_orders").insert({ ...row, courier_id: courierId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "تم تعديل الطلب" : "تم إنشاء الطلب");
      qc.invalidateQueries({ queryKey: DELIVERY_KEY });
      onOpenChange(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر الحفظ"),
  });

  const loc = order?.latitude != null ? `${order.latitude}, ${order.longitude}` : "";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl" dir="rtl">
        <DialogHeader><DialogTitle>{editing ? `تعديل الطلب #${order!.seq}` : "طلب توصيل جديد"}</DialogTitle></DialogHeader>
        <form key={order?.id ?? "new"} onSubmit={(e) => { e.preventDefault(); save.mutate(new FormData(e.currentTarget)); }} className="grid gap-4 sm:grid-cols-2">
          <Field label="اسم العميل" name="customer_name" required defaultValue={order?.customer_name} />
          <Field label="رقم الطلب لدى المتجر (اختياري)" name="ref" defaultValue={order?.ref ?? ""} dir="ltr" />
          <Field label="الهاتف" name="phone" required defaultValue={order?.phone} dir="ltr" inputMode="tel" />
          <Field label="هاتف آخر" name="alt_phone" defaultValue={order?.alt_phone ?? ""} dir="ltr" inputMode="tel" />
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="dl-address">العنوان بالتفصيل</Label>
            <Textarea id="dl-address" name="address" rows={2} defaultValue={order?.address} maxLength={500} placeholder="الشارع، رقم العمارة، الدور، علامة مميزة" />
          </div>
          <Field label="المنطقة / الحي" name="area" defaultValue={order?.area ?? ""} />
          <div className="space-y-2">
            <Label htmlFor="dl-location" className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> الموقع (رابط خرائط أو إحداثيات)</Label>
            <Input id="dl-location" name="location" defaultValue={loc} dir="ltr" placeholder="https://maps.google.com/… أو 30.05, 31.33" />
          </div>
          <Field label="المبلغ المطلوب تحصيله (ج.م)" name="cod_amount" defaultValue={order ? String(order.cod_amount) : "0"} dir="ltr" inputMode="decimal" />
          <Field label="تاريخ التوصيل" name="scheduled_date" type="date" defaultValue={order?.scheduled_date ?? cairoToday()} dir="ltr" />
          <div className="space-y-2 sm:col-span-2">
            <Label>مندوب التوصيل</Label>
            <Select value={courier} onValueChange={setCourier} dir="rtl">
              <SelectTrigger aria-label="مندوب التوصيل"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>بدون إسناد الآن</SelectItem>
                {couriers.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name} · {c.employee_code}</SelectItem>)}
              </SelectContent>
            </Select>
            {!couriers.length && <p className="text-xs text-muted-foreground">لا يوجد مناديب بعد — امنح دور «مندوب توصيل» من إعدادات الشركة ← الصلاحيات.</p>}
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="dl-notes">ملاحظات للمندوب</Label>
            <Textarea id="dl-notes" name="notes" rows={2} defaultValue={order?.notes ?? ""} maxLength={500} />
          </div>
          <Button type="submit" className="sm:col-span-2" disabled={save.isPending}>{save.isPending ? "جارٍ الحفظ…" : editing ? "حفظ التعديل" : "إنشاء الطلب"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, name, ...rest }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={`dl-${name}`}>{label}</Label>
      <Input id={`dl-${name}`} name={name} {...rest} />
    </div>
  );
}
