import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Upload, Download, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CUSTOMER_IMPORT_HEADERS, MAX_CUSTOMER_ROWS, reviewCustomerRows, routeSummary, type ReviewedCustomerRow } from "@/lib/sales-import";
import { importSalesCustomers } from "@/lib/operations.functions";

/** Sales managers: upload customers with their visit routes and responsible rep (by employee code), review, then add. */
export function CustomerImport({ existing }: { existing: { name: string; phone: string }[] }) {
  const qc = useQueryClient();
  const send = useServerFn(importSalesCustomers);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ReviewedCustomerRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ inserted: number; skipped: { row: number; name: string; reason: string }[] } | null>(null);
  const valid = rows.flatMap((r) => (r.customer ? [r.customer] : []));

  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[...CUSTOMER_IMPORT_HEADERS], ["سوبر ماركت النور", "01001234567", "شبرا - شارع الترعة", "خط الأحد - شبرا", "E001"]]), "العملاء");
    XLSX.writeFile(book, "nawah-sales-customers.xlsx");
  }
  async function read(file?: File) {
    setRows([]); setResult(null); setError("");
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("الملف أكبر من 5 ميجابايت"); return; }
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const first = book.SheetNames[0];
      const sheet = first ? book.Sheets[first] : undefined;
      if (!sheet) throw new Error("لا توجد ورقة بيانات في الملف");
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!data.length || data.length > MAX_CUSTOMER_ROWS) throw new Error(`الملف يجب أن يحتوي من 1 إلى ${MAX_CUSTOMER_ROWS} عميل`);
      setRows(reviewCustomerRows(data, existing));
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر قراءة الملف"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function execute() {
    setBusy(true); setError("");
    try {
      const out = await send({ data: { rows: valid } });
      setResult(out); setRows([]);
      await qc.invalidateQueries({ queryKey: ["sales"] });
      toast.success(`تمت إضافة ${out.inserted} عميل`);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر الاستيراد"); }
    finally { setBusy(false); }
  }

  return <>
    <Button variant="outline" onClick={() => setOpen(true)}><Upload />استيراد عملاء Excel</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>استيراد العملاء وخطوط السير</DialogTitle><DialogDescription>كل صف عميل واحد: الاسم والهاتف والعنوان وخط السير وكود المندوب المسؤول من شؤون الموظفين.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={template}><Download />تنزيل النموذج</Button><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload />اختيار ملف Excel</Button><input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="ملف العملاء" onChange={(e) => read(e.target.files?.[0])} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {rows.length > 0 && <div className="space-y-4">
          <p className="text-sm">جاهز للإضافة {valid.length} · به ملاحظات {rows.length - valid.length}</p>
          {valid.length > 0 && <div className="flex flex-wrap gap-2">{routeSummary(valid).map((r) => <span key={r.route} className="rounded-full border px-3 py-1 text-xs">{r.route}: {r.customers}</span>)}</div>}
          <div className="max-h-64 overflow-auto"><table className="w-full text-sm"><thead><tr className="border-b"><th className="p-2 text-start">الصف</th><th className="p-2 text-start">العميل</th><th className="p-2 text-start">خط السير</th><th className="p-2 text-start">المندوب</th><th className="p-2 text-start">الحالة</th></tr></thead><tbody>{rows.map((r) => <tr key={r.row} className="border-b"><td className="p-2">{r.row}</td><td className="p-2">{r.name || "—"}</td><td className="p-2">{r.customer?.route_name || "—"}</td><td className="p-2" dir="ltr">{r.customer?.rep_code || "—"}</td><td className={`p-2 ${r.error ? "text-destructive" : "text-success"}`}>{r.error ?? "جاهز"}</td></tr>)}</tbody></table></div>
          <Button disabled={busy || !valid.length} onClick={execute}><CheckCircle2 />{busy ? "جارٍ الإضافة…" : `إضافة ${valid.length} عميل`}</Button>
        </div>}
        {result && <div className="space-y-2 text-sm"><p className="font-semibold">تمت إضافة {result.inserted} · لم يُضف {result.skipped.length}</p>{result.skipped.map((s) => <p key={s.row} className="text-destructive">الصف {s.row} — {s.name}: {s.reason}</p>)}</div>}
      </DialogContent>
    </Dialog>
  </>;
}
