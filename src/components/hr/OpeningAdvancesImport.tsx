import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OPENING_HEADERS, openingTotal, parseOpeningAdvances, type OpeningResult } from "@/lib/opening-advances";

/** Imports remaining advance balances from a previous system, with a review before saving. */
export function OpeningAdvancesImport() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<OpeningResult | null>(null);
  const template = async () => {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([[...OPENING_HEADERS], ["1001", "ADV-2026-01", "2026-06-01", "2026-12", 500], ["1001", "ADV-2026-01", "2026-06-01", "2027-01", 500]]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "سلف سابقة"); XLSX.writeFile(wb, "nawah-opening-advances.xlsx");
  };
  const read = async (file: File) => {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = wb.Sheets[wb.SheetNames[0] ?? ""]; if (!sheet) { toast.error("الملف فارغ"); return; }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "" });
    setResult(parseOpeningAdvances(rows.slice(1)));
  };
  const save = useMutation({
    mutationFn: async () => {
      if (!result?.advances.length || result.errors.length) throw new Error("صحح أخطاء الملف أولًا");
      const { data, error } = await supabase.rpc("hr_import_opening_advances", { _rows: result.advances });
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => { toast.success(`استُوردت ${n} سلفة بأقساطها`); setOpen(false); setResult(null); qc.invalidateQueries({ queryKey: ["advances"] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Upload className="h-4 w-4" /> أرصدة سلف سابقة</Button>
      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setResult(null); }}>
        <DialogContent dir="rtl" className="max-h-[85vh] max-w-xl overflow-y-auto">
          <DialogHeader><DialogTitle>استيراد أرصدة السلف من النظام السابق</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">سطر لكل قسط متبقٍ: كود الموظف، مرجع السلفة، تاريخها، شهر القسط (YYYY-MM)، قيمته. الأقساط تُخصم تلقائيًا في مسير شهرها.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={template}><Download className="h-4 w-4" /> تنزيل النموذج</Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm"><Upload className="h-4 w-4" /> اختيار ملف<input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} /></label>
          </div>
          {result && (
            <div className="space-y-2 text-sm">
              {result.errors.map(e => <p key={e} role="alert" className="text-destructive">{e}</p>)}
              {result.advances.map(a => <div key={a.reference} className="flex justify-between rounded-md border p-2"><span>{a.employee_code} · {a.reference}</span><span className="num">{a.installments.length} أقساط · {openingTotal(a).toLocaleString("ar-EG")} ج.م</span></div>)}
              <Button className="w-full" disabled={!result.advances.length || result.errors.length > 0 || save.isPending} onClick={() => save.mutate()}>اعتماد الاستيراد ({result.advances.length})</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
