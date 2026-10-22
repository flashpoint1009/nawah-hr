import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Upload, Download, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { reviewCredentials } from "@/lib/credential-import";
import { importCredentials } from "@/lib/credential-import.functions";

export function CredentialImport() {
  const [open,setOpen] = useState(false);
  const [rows,setRows] = useState<ReturnType<typeof reviewCredentials>>([]);
  const [results,setResults] = useState<{code:string;ok:boolean;message:string}[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const send = useServerFn(importCredentials);
  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([["كود الموظف","البريد الإلكتروني","كلمة المرور"],["001","employee@example.com",""]]),"بيانات الدخول");
    XLSX.writeFile(book,"nawah-login-template.xlsx");
  }
  async function read(file?: File) {
    setRows([]); setResults([]); setError("");
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {setError("الملف أكبر من ٥ ميجابايت"); return;}
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(),{type:"array"});
      const firstSheet = book.SheetNames[0];
      const sheet = firstSheet ? book.Sheets[firstSheet] : undefined;
      if (!sheet) throw new Error("لا توجد ورقة بيانات");
      const data = XLSX.utils.sheet_to_json<Record<string,unknown>>(sheet,{defval:""});
      if (!data.length || data.length > 500) throw new Error("الملف يجب أن يحتوي على ١ إلى ٥٠٠ موظف");
      setRows(reviewCredentials(data));
    } catch {setError("تعذّر قراءة الملف؛ تحقق من الأعمدة وعدد الصفوف (حتى ٥٠٠)");}
    finally {setBusy(false); if(input.current) input.current.value="";}
  }
  async function execute() {
    const valid = rows.flatMap(r => r.credential ? [r.credential] : []);
    setBusy(true); setError(""); setResults([]);
    const completed: typeof results = [];
    try {
      for (let i=0;i<valid.length;i+=10) {
        completed.push(...await send({data:valid.slice(i,i+10)}));
        setResults([...completed]);
      }
    } catch {setError("توقف الاستيراد؛ راجع النتائج قبل إعادة رفع الموظفين الذين لم يتم تحديثهم");}
    finally {setRows([]); setBusy(false);}
  }
  return <>
    <Button variant="outline" onClick={()=>setOpen(true)}><Upload className="h-4 w-4"/> رفع بيانات الدخول Excel</Button>
    <Dialog open={open} onOpenChange={value=>{if(!busy){setOpen(value); if(!value){setRows([]);setResults([]);setError("");}}}}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl" onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} onPointerDownOutside={e=>{if(busy)e.preventDefault();}}>
        <DialogHeader><DialogTitle>استيراد بيانات دخول الموظفين</DialogTitle><DialogDescription>تحديث الحسابات الحالية دون تغيير الصلاحيات أو إنشاء موظفين جدد.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={template}><Download className="h-4 w-4"/> تنزيل النموذج</Button>
          <Button variant="outline" disabled={busy} onClick={()=>input.current?.click()}><Upload className="h-4 w-4"/> اختيار ملف Excel</Button>
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" aria-label="ملف بيانات الدخول" className="hidden" onChange={e=>read(e.target.files?.[0])}/>
        </div>
        <p className="text-sm text-muted-foreground">الأعمدة: كود الموظف، البريد الإلكتروني، كلمة المرور. احتفظ بالكود وكلمة المرور كنص. كلمات المرور لا تظهر في المعاينة ولا تُحفظ في ملفات الموظفين؛ احذف ملفك بعد الاستيراد.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {rows.length > 0 && <>
          <p className="text-sm">{rows.filter(r=>!r.error).length} صالح · {rows.filter(r=>r.error).length} يحتاج مراجعة</p>
          <div className="max-h-64 overflow-auto"><table className="w-full text-start text-sm"><thead><tr className="border-b"><th className="p-2 text-start">الكود</th><th className="p-2 text-start">البريد</th><th className="p-2 text-start">الحالة</th></tr></thead><tbody>{rows.map(r=><tr key={r.row} className="border-b"><td className="p-2">{r.code}</td><td className="break-all p-2" dir="ltr">{r.email}</td><td className="p-2">{r.error || "جاهز"}</td></tr>)}</tbody></table></div>
          <p className="text-sm text-destructive">التنفيذ يستبدل البريد وكلمة المرور للحسابات الصالحة. حسابك الحالي محمي من التعديل.</p>
          <Button disabled={busy || !rows.some(r=>r.credential)} onClick={execute}><CheckCircle2 className="h-4 w-4"/>{busy ? "جارٍ التحديث…" : "تأكيد تحديث الحسابات الصالحة"}</Button>
        </>}
        {results.length > 0 && <div className="space-y-2"><p className="font-semibold">تم تحديث {results.filter(r=>r.ok).length} · لم يُحدّث {results.filter(r=>!r.ok).length}</p>{results.map((r,i)=><p key={i} className={r.ok ? "text-sm text-foreground" : "text-sm text-destructive"}>{r.code} — {r.message}</p>)}</div>}
      </DialogContent>
    </Dialog>
  </>;
}