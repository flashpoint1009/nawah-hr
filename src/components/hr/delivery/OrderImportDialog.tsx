import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { IMPORT_TEMPLATE_HEADERS, parseOrderRows, type ImportError, type OrderDraft } from "@/lib/delivery-rules";
import { cairoToday } from "@/lib/date-range";
import { DELIVERY_KEY, type CourierRow } from "@/hooks/use-delivery";
import { money } from "./StatusPill";

type Props = { open: boolean; onOpenChange: (v: boolean) => void; couriers: CourierRow[] };

export function OrderImportDialog({ open, onOpenChange, couriers }: Props) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  const [orders, setOrders] = useState<OrderDraft[]>([]);
  const [errors, setErrors] = useState<ImportError[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const reset = () => { setFile(""); setOrders([]); setErrors([]); setMissing([]); if (input.current) input.current.value = ""; };

  async function read(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      const book = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const sheet = book.Sheets[book.SheetNames[0]!];
      if (!sheet) throw new Error("الملف فارغ");
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: true });
      const couriersByCode = new Map<string, string>();
      for (const c of couriers) { couriersByCode.set(c.employee_code, c.id); couriersByCode.set(c.employee_code.replace(/^0+/, ""), c.id); }
      const today = cairoToday();
      const first = parseOrderRows(rows, { couriersByCode, today });
      const refs = [...new Set(first.orders.map((o) => o.ref).filter((r): r is string => !!r))];
      const existingRefs = new Set<string>();
      for (let i = 0; i < refs.length; i += 200) {
        const { data } = await supabase.from("dl_orders").select("ref").in("ref", refs.slice(i, i + 200));
        for (const r of data ?? []) if (r.ref) existingRefs.add(r.ref);
      }
      const parsed = existingRefs.size ? parseOrderRows(rows, { couriersByCode, today, existingRefs }) : first;
      setFile(f.name); setOrders(parsed.orders); setErrors(parsed.errors); setMissing(parsed.missingColumns);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر قراءة الملف");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      for (let i = 0; i < orders.length; i += 200) {
        const chunk = orders.slice(i, i + 200).map(({ row: _row, ...o }) => o);
        const { error } = await supabase.from("dl_orders").insert(chunk);
        if (error) throw new Error(`توقف الحفظ عند الصف ${orders[i]!.row}: ${error.message}`);
      }
      toast.success(`تم استيراد ${orders.length.toLocaleString("ar-EG")} طلب`);
      qc.invalidateQueries({ queryKey: DELIVERY_KEY });
      reset();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر الحفظ");
      qc.invalidateQueries({ queryKey: DELIVERY_KEY });
    } finally {
      setBusy(false);
    }
  }

  function template() {
    const ws = XLSX.utils.aoa_to_sheet([
      IMPORT_TEMPLATE_HEADERS,
      ["A-1001", "محمد أحمد", "01012345678", "", "12 ش عباس العقاد، الدور 3", "مدينة نصر", "30.0561, 31.3301", 350, "الاتصال قبل الوصول", couriers[0]?.employee_code ?? "", cairoToday()],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "الطلبات");
    XLSX.writeFile(wb, "نموذج-طلبات-التوصيل.xlsx");
  }

  const total = orders.reduce((n, o) => n + o.cod_amount, 0);
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl" dir="rtl">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-primary" /> استيراد طلبات من Excel</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">
          الأعمدة المطلوبة: <b>اسم العميل</b>، <b>الهاتف</b>، <b>العنوان</b> (أو الموقع). اختياري: رقم الطلب، هاتف آخر، المنطقة، الموقع (رابط خرائط أو إحداثيات)، المبلغ، ملاحظات، كود المندوب، تاريخ التوصيل. نفهم التسميات الشائعة بالعربي والإنجليزي.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={template}><Download className="h-4 w-4" /> تحميل النموذج</Button>
          <Button onClick={() => input.current?.click()} disabled={busy}><Upload className="h-4 w-4" /> {file ? "ملف آخر" : "اختيار الملف"}</Button>
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="ملف الطلبات" onChange={(e) => read(e.target.files?.[0])} />
        </div>
        {file && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-xl bg-success/10 p-3"><div className="num text-xl font-bold text-success">{orders.length.toLocaleString("ar-EG")}</div>جاهز للحفظ</div>
              <div className="rounded-xl bg-destructive/10 p-3"><div className="num text-xl font-bold text-destructive">{errors.length.toLocaleString("ar-EG")}</div>صف به خطأ</div>
              <div className="rounded-xl bg-secondary p-3"><div className="num text-xl font-bold text-primary">{money(total)}</div>إجمالي التحصيل</div>
            </div>
            {missing.length > 0 && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">لم نجد أعمدة: {missing.join("، ")}. حمّل النموذج وقارن العناوين.</p>}
            {errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl border p-3 text-sm">
                {errors.slice(0, 100).map((e) => <div key={`${e.row}-${e.message}`} className="py-0.5"><span className="num text-muted-foreground">صف {e.row}:</span> {e.message}</div>)}
              </div>
            )}
            {orders.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="p-2 text-start">العميل</th><th className="p-2 text-start">الهاتف</th><th className="p-2 text-start">العنوان</th><th className="p-2 text-start">المبلغ</th><th className="p-2 text-start">المندوب</th></tr></thead>
                  <tbody>{orders.slice(0, 50).map((o) => (
                    <tr key={o.row} className="border-t"><td className="p-2">{o.customer_name}</td><td className="num p-2" dir="ltr">{o.phone}</td><td className="max-w-48 truncate p-2">{o.area ? `${o.area} — ` : ""}{o.address}</td><td className="num p-2">{money(o.cod_amount)}</td><td className="p-2">{couriers.find((c) => c.id === o.courier_id)?.full_name ?? "—"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            <Button className="w-full" size="lg" disabled={busy || !orders.length} onClick={save}>
              {busy ? "جارٍ الحفظ…" : `حفظ ${orders.length.toLocaleString("ar-EG")} طلب${errors.length ? " وتجاهل الصفوف الخاطئة" : ""}`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
