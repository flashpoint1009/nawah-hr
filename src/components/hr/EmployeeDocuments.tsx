import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Eye, FileUp, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const DOC_TYPES: { key: string; label: string; required?: boolean }[] = [
  { key: "national_id", label: "البطاقة (الرقم القومي)", required: true },
  { key: "birth_certificate", label: "شهادة الميلاد", required: true },
  { key: "qualification", label: "المؤهل الدراسي", required: true },
  { key: "criminal_record", label: "الفيش الجنائي", required: true },
  { key: "military", label: "موقف التجنيد" },
  { key: "contract", label: "عقد العمل" },
  { key: "other", label: "مستند آخر" },
];
const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

/** Employee documents: HR uploads/views/deletes; files live in private storage under the company folder. */
export function EmployeeDocuments({ userId, tenantId, canEdit, uploaderId }: { userId: string; tenantId: string; canEdit: boolean; uploaderId?: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("national_id");
  const [expires, setExpires] = useState("");

  const docs = useQuery({
    queryKey: ["employee_documents", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_employee_documents").select("*").eq("user_id", userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_BYTES) throw new Error("حجم الملف أكبر من 10 ميجا");
      if (!ACCEPT.split(",").includes(file.type)) throw new Error("الملف لازم يكون صورة أو PDF");
      const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${tenantId}/${userId}/${docType}-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("hr-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw up.error;
      const { error } = await supabase.from("hr_employee_documents").insert({
        tenant_id: tenantId, user_id: userId, doc_type: docType, file_path: path, file_name: file.name,
        mime_type: file.type, size_bytes: file.size, expires_on: expires || null, uploaded_by: uploaderId ?? null,
      });
      if (error) { await supabase.storage.from("hr-documents").remove([path]); throw error; }
    },
    onSuccess: () => { toast.success("تم رفع المستند"); setExpires(""); qc.invalidateQueries({ queryKey: ["employee_documents", userId] }); },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (d: { id: string; file_path: string }) => {
      const { error } = await supabase.from("hr_employee_documents").delete().eq("id", d.id);
      if (error) throw error;
      await supabase.storage.from("hr-documents").remove([d.file_path]);
    },
    onSuccess: () => { toast.success("تم حذف المستند"); qc.invalidateQueries({ queryKey: ["employee_documents", userId] }); },
    onError: (e) => toast.error(e.message),
  });

  const open = async (path: string) => {
    const { data, error } = await supabase.storage.from("hr-documents").createSignedUrl(path, 300);
    if (error || !data) { toast.error(error?.message ?? "تعذر فتح الملف"); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };

  const list = docs.data ?? [];
  const has = new Set(list.map((d) => d.doc_type));
  const label = (k: string) => DOC_TYPES.find((t) => t.key === k)?.label ?? k;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {DOC_TYPES.filter((t) => t.required).map((t) => (
          <span key={t.key} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${has.has(t.key) ? "border-success/40 bg-secondary text-success" : "bg-gold-soft text-accent-foreground"}`}>
            {has.has(t.key) ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}{t.label}{has.has(t.key) ? "" : " — ناقص"}
          </span>
        ))}
      </div>

      {canEdit && (
        <div className="grid items-end gap-3 rounded-xl border border-dashed p-4 sm:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-1.5">
            <Label>نوع المستند</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
              {DOC_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>تاريخ الانتهاء (اختياري)</Label>
            <Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </div>
          <Button type="button" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
            <FileUp className="h-4 w-4" /> {upload.isPending ? "جارٍ الرفع…" : "رفع ملف"}
          </Button>
          <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
          <p className="text-xs text-muted-foreground sm:col-span-3">صورة (JPG / PNG) أو PDF، حتى 10 ميجا. الملفات خاصة ومحفوظة باسم الشركة ولا يراها إلا الموارد البشرية والموظف نفسه.</p>
        </div>
      )}

      <div className="divide-y rounded-xl border">
        {list.map((d) => {
          const expired = d.expires_on && d.expires_on < new Date().toISOString().slice(0, 10);
          return (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <div className="font-medium">{label(d.doc_type)}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {d.file_name} · <span dir="ltr">{d.created_at.slice(0, 10)}</span>
                  {d.expires_on && <> · <span className={expired ? "font-semibold text-destructive" : ""}>ينتهي <span dir="ltr">{d.expires_on}</span>{expired ? " (منتهي)" : ""}</span></>}
                </div>
              </div>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => open(d.file_path)}><Eye className="h-4 w-4" /> عرض</Button>
                {canEdit && <Button type="button" size="sm" variant="ghost" aria-label="حذف" onClick={() => { if (confirm("حذف المستند؟")) remove.mutate(d); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            </div>
          );
        })}
        {!list.length && <p className="p-6 text-center text-sm text-muted-foreground">{docs.isPending ? "جارٍ التحميل…" : "لا توجد مستندات مرفوعة بعد."}</p>}
      </div>
    </div>
  );
}
