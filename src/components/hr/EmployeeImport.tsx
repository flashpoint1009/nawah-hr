import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Upload, Download, CheckCircle2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EMPLOYEE_IMPORT_HEADERS, reviewEmployeeRows, type ReviewedEmployeeRow } from "@/lib/employee-import";
import { importEmployees } from "@/lib/hr-staff.functions";

/** Bulk employee import dialog (company setup): template → upload → preview → confirm in batches of 20. */
export function EmployeeImport({ existingCodes }: { existingCodes: string[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ReviewedEmployeeRow[]>([]);
  const [results, setResults] = useState<{ code: string; ok: boolean; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const send = useServerFn(importEmployees);
  const qc = useQueryClient();

  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
      [...EMPLOYEE_IMPORT_HEADERS],
      ["001", "اسم الموظف", "محاسب", "2024-01-01", "01000000000", "", "الحسابات", "المقر", "صباحية", "", "5000", "0", "5000", "", ""],
    ]), "الموظفون");
    XLSX.writeFile(book, "nawah-employees-template.xlsx");
  }

  async function read(file?: File) {
    setRows([]); setResults([]); setError("");
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("الملف أكبر من ٥ ميجابايت"); return; }
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheet = book.SheetNames[0];
      const sheet = firstSheet ? book.Sheets[firstSheet] : undefined;
      if (!sheet) throw new Error("لا توجد ورقة بيانات");
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!data.length || data.length > 500) throw new Error("الملف يجب أن يحتوي على ١ إلى ٥٠٠ موظف");
      setRows(reviewEmployeeRows(data, new Set(existingCodes.map((c) => c.toLowerCase()))));
    } catch { setError("تعذّر قراءة الملف؛ تحقق من الأعمدة وعدد الصفوف (حتى ٥٠٠)"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  async function execute() {
    const valid = rows.flatMap((r) => (r.employee ? [r.employee] : []));
    setBusy(true); setError(""); setResults([]);
    const completed: typeof results = [];
    try {
      for (let i = 0; i < valid.length; i += 20) {
        completed.push(...await send({ data: { rows: valid.slice(i, i + 20) } }));
        setResults([...completed]);
      }
      qc.invalidateQueries({ queryKey: ["employees"] });
    } catch { setError("توقف الاستيراد؛ راجع النتائج قبل إعادة رفع من لم يُنشأ"); }
    finally { setRows([]); setBusy(false); }
  }

  const validCount = rows.filter((r) => !r.error).length;
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}><Users className="h-4 w-4" /> استيراد موظفين Excel</Button>
    <Dialog open={open} onOpenChange={(v) => { if (!busy) { setOpen(v); if (!v) { setRows([]); setResults([]); setError(""); } } }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl" onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }} onPointerDownOutside={(e) => { if (busy) e.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>استيراد الموظفين دفعة واحدة</DialogTitle>
          <DialogDescription>إنشاء ملفات الموظفين من ملف Excel — المطلوب فقط الكود والاسم، والباقي اختياري.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={template}><Download className="h-4 w-4" /> تنزيل النموذج</Button>
          <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload className="h-4 w-4" /> اختيار ملف Excel</Button>
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" aria-label="ملف الموظفين" className="hidden" onChange={(e) => read(e.target.files?.[0])} />
        </div>
        <p className="text-sm text-muted-foreground">
          الأعمدة: {EMPLOYEE_IMPORT_HEADERS.join("، ")}. القسم والفرع والوردية تُكتب بالاسم كما هي مسجلة في الشركة. رصيد الإجازات يُحسب تلقائيًا من تاريخ التعيين. من بلا بريد يُنشأ له حساب داخلي، وتُرفع بيانات الدخول لاحقًا من شاشة الصلاحيات.
        </p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {rows.length > 0 && <>
          <p className="text-sm">{validCount} صالح · {rows.length - validCount} يحتاج مراجعة</p>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-start text-sm">
              <thead><tr className="border-b"><th className="p-2 text-start">الكود</th><th className="p-2 text-start">الاسم</th><th className="p-2 text-start">الحالة</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.row} className="border-b"><td className="p-2" dir="ltr">{r.code || "—"}</td><td className="p-2">{r.name || "—"}</td><td className="p-2">{r.error || "جاهز"}</td></tr>)}</tbody>
            </table>
          </div>
          <Button disabled={busy || !validCount} onClick={execute}><CheckCircle2 className="h-4 w-4" />{busy ? "جارٍ الإنشاء…" : `تأكيد إنشاء ${validCount} موظف`}</Button>
        </>}
        {results.length > 0 && (
          <div className="space-y-2">
            <p className="font-semibold">تم إنشاء {results.filter((r) => r.ok).length} · لم يُنشأ {results.filter((r) => !r.ok).length}</p>
            <div className="max-h-48 overflow-auto">{results.map((r, i) => <p key={i} className={r.ok ? "text-sm text-foreground" : "text-sm text-destructive"}>{r.code} — {r.message}</p>)}</div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  </>;
}
