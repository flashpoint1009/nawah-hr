import { useRef, useState } from "react";
import { Paperclip, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import { formFileError, formFilePath } from "@/lib/operations-rules";

/** Uploads one private attachment for a form request; the database re-checks it belongs to the sender before saving the request. */
export function FormFileInput({ label, value, onUploaded }: { label: string; value: string; onUploaded: (path: string) => void }) {
  const { data: me } = useMe();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  async function pick(file?: File) {
    if (!file) return;
    const problem = formFileError(file);
    if (problem) { toast.error(problem); return; }
    if (!me?.tenantId) { toast.error("تعذر تحديد الشركة"); return; }
    setBusy(true);
    try {
      const path = formFilePath(me.tenantId, me.user.id, file.type, crypto.randomUUID());
      const up = await supabase.storage.from("form-files").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error("تعذر رفع المرفق");
      if (value) await supabase.storage.from("form-files").remove([value]);
      setFileName(file.name); onUploaded(path);
    } catch (e) { toast.error(e instanceof Error ? e.message : "تعذر رفع المرفق"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return <div className="grid gap-2 text-sm">
    <span>{label}</span>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}><Paperclip />{busy ? "جارٍ الرفع…" : value ? "تغيير المرفق" : "إرفاق ملف"}</Button>
      <span className="min-w-0 break-all text-muted-foreground">{value ? `تم الإرفاق${fileName ? `: ${fileName}` : ""}` : "PDF أو صورة حتى 10 ميجابايت"}</span>
    </div>
    <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" aria-label={`ملف ${label}`} onChange={(e) => pick(e.target.files?.[0])} />
  </div>;
}

/** Opens a private attachment through a short-lived link; storage rules decide who may read it. */
export function FormFileLink({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    const r = await supabase.storage.from("form-files").createSignedUrl(path, 120);
    setBusy(false);
    if (r.error || !r.data) { toast.error("تعذر فتح المرفق"); return; }
    window.open(r.data.signedUrl, "_blank", "noopener");
  }
  return <Button type="button" size="sm" variant="outline" disabled={busy} onClick={open}><ExternalLink />فتح المرفق</Button>;
}
