import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, PackageCheck, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CONTRACT_TYPES, HIRING_DOCS, contractAlerts, defaultProbationEnd, docsCompleteness, openCustody } from "@/lib/personnel-file";

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const today = () => new Date().toISOString().slice(0, 10);

type Props = { userId: string; tenantId: string; hireDate: string | null; canEdit: boolean; actorId?: string };

export function PersonnelFile({ userId, tenantId, hireDate, canEdit, actorId }: Props) {
  const qc = useQueryClient();
  const key = ["personnel-file", userId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [p, c, k] = await Promise.all([
        supabase.from("profiles").select("contract_type,contract_start,contract_end,probation_end").eq("id", userId).maybeSingle(),
        supabase.from("hr_hiring_checklist").select("item_key,received").eq("user_id", userId),
        supabase.from("hr_custody").select("*").eq("user_id", userId).order("handed_at", { ascending: false }),
      ]);
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      if (k.error) throw k.error;
      return { contract: p.data, docs: (c.data ?? []).filter((r) => r.received).map((r) => r.item_key), custody: k.data ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const [ct, setCt] = useState({ contract_type: "", contract_start: "", contract_end: "", probation_end: "" });
  useEffect(() => {
    const c = data?.contract;
    if (c) setCt({ contract_type: c.contract_type ?? "", contract_start: c.contract_start ?? "", contract_end: c.contract_end ?? "", probation_end: c.probation_end ?? "" });
  }, [data?.contract]);

  const saveContract = useMutation({
    mutationFn: async () => {
      if (ct.contract_type === "fixed" && !ct.contract_end) throw new Error("العقد محدد المدة يحتاج تاريخ انتهاء");
      const { error } = await supabase.from("profiles").update({
        contract_type: ct.contract_type || null, contract_start: ct.contract_start || null,
        contract_end: ct.contract_end || null, probation_end: ct.probation_end || null,
      } as never).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ بيانات العقد"); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  const toggleDoc = useMutation({
    mutationFn: async ({ k, on }: { k: string; on: boolean }) => {
      const { error } = on
        ? await supabase.from("hr_hiring_checklist").upsert({ tenant_id: tenantId, user_id: userId, item_key: k, received: true, received_at: today(), updated_by: actorId ?? null }, { onConflict: "user_id,item_key" })
        : await supabase.from("hr_hiring_checklist").delete().eq("user_id", userId).eq("item_key", k);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });

  const [item, setItem] = useState({ item: "", serial: "", value: "" });
  const addCustody = useMutation({
    mutationFn: async () => {
      if (!item.item.trim()) throw new Error("اكتب اسم العهدة");
      const { error } = await supabase.from("hr_custody").insert({ tenant_id: tenantId, user_id: userId, item: item.item.trim(), serial: item.serial || null, value: Number(item.value || 0), created_by: actorId ?? null });
      if (error) throw error;
    },
    onSuccess: () => { setItem({ item: "", serial: "", value: "" }); toast.success("تم تسليم العهدة"); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const custodyAction = useMutation({
    mutationFn: async ({ id, del }: { id: string; del?: boolean }) => {
      const { error } = del
        ? await supabase.from("hr_custody").delete().eq("id", id)
        : await supabase.from("hr_custody").update({ returned_at: today() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });

  if (!data) return <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>;
  const comp = docsCompleteness(data.docs);
  const alerts = contractAlerts(data.contract ?? {}, today());
  const open = openCustody(data.custody);

  return (
    <div className="space-y-6">
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div key={a.kind} className={`flex items-center gap-2 rounded-md border p-3 text-sm ${a.level === "overdue" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-gold bg-gold-soft"}`}>
              <AlertTriangle className="h-4 w-4 shrink-0" /> {a.text}
            </div>
          ))}
        </div>
      )}

      <section className="space-y-3">
        <h3 className="font-semibold">العقد وفترة الاختبار</h3>
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5"><Label>نوع العقد</Label>
            <select className={sel} disabled={!canEdit} value={ct.contract_type} onChange={(e) => setCt({ ...ct, contract_type: e.target.value })}>
              <option value="">—</option>{Object.entries(CONTRACT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="space-y-1.5"><Label>بداية العقد</Label><Input type="date" disabled={!canEdit} value={ct.contract_start} onChange={(e) => setCt({ ...ct, contract_start: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>نهاية العقد</Label><Input type="date" disabled={!canEdit || ct.contract_type === "open"} value={ct.contract_end} onChange={(e) => setCt({ ...ct, contract_end: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>نهاية فترة الاختبار</Label>
            <Input type="date" disabled={!canEdit} value={ct.probation_end} onChange={(e) => setCt({ ...ct, probation_end: e.target.value })} />
            {canEdit && hireDate && !ct.probation_end && (
              <button type="button" className="text-xs text-primary underline" onClick={() => setCt({ ...ct, probation_end: defaultProbationEnd(hireDate) })}>اقتراح: 3 شهور من التعيين</button>
            )}
          </div>
        </div>
        {canEdit && <Button size="sm" onClick={() => saveContract.mutate()} disabled={saveContract.isPending}>حفظ العقد</Button>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">مسوغات التعيين</h3>
          <span className="text-sm text-muted-foreground">{comp.done} من {comp.total} · {comp.percent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${comp.percent}%` }} /></div>
        <div className="grid gap-2 sm:grid-cols-2">
          {HIRING_DOCS.map((d) => {
            const on = data.docs.includes(d.key);
            return (
              <label key={d.key} className="flex items-center gap-2 rounded-md border p-2.5 text-sm">
                <input type="checkbox" disabled={!canEdit || toggleDoc.isPending} checked={on} onChange={(e) => toggleDoc.mutate({ k: d.key, on: e.target.checked })} />
                <span className={on ? "" : "text-muted-foreground"}>{d.label}</span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">القائمة أساسية وفق الممارسة المصرية؛ ارفع صور الأوراق نفسها من تبويب «المستندات».</p>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">العُهد</h3>
          <span className="text-sm text-muted-foreground">لم تُرد: {open.count} · قيمتها {open.value.toLocaleString("ar-EG")} ج</span>
        </div>
        {canEdit && (
          <div className="grid gap-2 sm:grid-cols-[2fr_1.5fr_1fr_auto]">
            <Input placeholder="العهدة (لابتوب، خط، سيارة…)" value={item.item} onChange={(e) => setItem({ ...item, item: e.target.value })} />
            <Input placeholder="الرقم التسلسلي" value={item.serial} onChange={(e) => setItem({ ...item, serial: e.target.value })} />
            <Input type="number" min={0} placeholder="القيمة" value={item.value} onChange={(e) => setItem({ ...item, value: e.target.value })} />
            <Button onClick={() => addCustody.mutate()} disabled={addCustody.isPending}>تسليم</Button>
          </div>
        )}
        <div className="divide-y rounded-md border">
          {data.custody.length === 0 && <p className="p-3 text-sm text-muted-foreground">لا توجد عُهد مسلّمة.</p>}
          {data.custody.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <div>
                <b>{r.item}</b>{r.serial && <span className="text-muted-foreground" dir="ltr"> · {r.serial}</span>}
                <div className="text-xs text-muted-foreground">سُلّمت {r.handed_at} · {Number(r.value).toLocaleString("ar-EG")} ج{r.returned_at && ` · رُدّت ${r.returned_at}`}</div>
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  {!r.returned_at && <Button size="sm" variant="outline" onClick={() => custodyAction.mutate({ id: r.id })}><PackageCheck className="h-4 w-4" /> استلام</Button>}
                  <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => custodyAction.mutate({ id: r.id, del: true })}><Trash2 className="h-4 w-4" /></Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
