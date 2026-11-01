import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Grid3x3, Save, Search } from "lucide-react";
import { Card } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { SCREEN_CHOICES } from "@/lib/screen-access";
import { listCompaniesAndDemos } from "@/lib/saas.functions";
import { saveCompanyScreens } from "@/lib/screen-access.functions";
import { toggleCeiling } from "@/lib/company-screens";

/** Master-only matrix: screens × companies. Switching a screen off hides it for the whole company and its staff menus. */
export function CompanyScreensPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const enabled = me?.isMaster === true;
  const companies = useQuery({ queryKey: ["master-companies"], queryFn: () => listCompaniesAndDemos(), enabled });
  const ceilings = useQuery({
    queryKey: ["company-screens"], enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_company_screens").select("tenant_id,blocked");
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.tenant_id, r.blocked ?? []])) as Record<string, string[]>;
    },
  });
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  useEffect(() => { if (ceilings.data) { setDraft(ceilings.data); setDirty(new Set()); } }, [ceilings.data]);
  const list = companies.data?.companies ?? [];
  const rows = useMemo(() => SCREEN_CHOICES.filter((c) => !q.trim() || c.label.includes(q.trim()) || c.group.includes(q.trim())), [q]);
  const save = useMutation({
    mutationFn: async () => { for (const id of dirty) await saveCompanyScreens({ data: { tenantId: id, blocked: draft[id] ?? [] } }); },
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ["company-screens"] }), qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: ["staff-roles"] })]); toast.success("تم تطبيق المصفوفة على الشركات وقوائم موظفيها"); },
    onError: (e) => toast.error(e.message),
  });
  if (!enabled) return null;
  const set = (tenant: string, key: string, on: boolean) => {
    setDraft((d) => ({ ...d, [tenant]: toggleCeiling(d[tenant] ?? [], key, on) }));
    setDirty((s) => new Set(s).add(tenant));
  };
  const setColumn = (tenant: string, on: boolean) => {
    setDraft((d) => ({ ...d, [tenant]: on ? [] : SCREEN_CHOICES.filter((c) => !c.key.startsWith("self:")).map((c) => c.key) }));
    setDirty((s) => new Set(s).add(tenant));
  };
  const groups = [...new Set(rows.map((c) => c.group))];
  return <Card className="mb-4 p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="flex items-center gap-2 font-semibold"><Grid3x3 className="h-4 w-4 text-primary" /> مصفوفة الشاشات لكل شركة</h3>
        <p className="text-xs text-muted-foreground">اقفل أو افتح أي شاشة لأي شركة؛ القفل يُطبَّق فورًا على قوائم كل موظفيها ويُشال من صلاحياتهم المحفوظة.</p></div>
      <div className="flex items-center gap-2">
        <div className="relative"><Search className="absolute start-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن شاشة" className="h-8 w-44 ps-7 text-xs" /></div>
        <Button size="sm" disabled={!dirty.size || save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : `حفظ${dirty.size ? ` (${dirty.size})` : ""}`}</Button>
      </div>
    </div>
    {companies.isLoading || ceilings.isLoading ? <p className="text-sm text-muted-foreground">جارٍ التحميل…</p> : companies.isError || ceilings.isError ? <p role="alert" className="text-sm text-destructive">تعذر تحميل الشركات.</p> :
    <div className="max-h-[70vh] overflow-auto rounded-lg border">
      <table className="w-full min-w-max text-sm">
        <thead className="sticky top-0 z-10 bg-card">
          <tr className="border-b">
            <th className="sticky start-0 z-20 bg-card p-2 text-start">الشاشة</th>
            {list.map((t) => { const off = (draft[t.id] ?? []).length; return <th key={t.id} className="p-2 text-center">
              <div className="font-semibold">{t.name}{dirty.has(t.id) && <span className="ms-1 text-gold">•</span>}</div>
              <div className="text-[11px] font-normal text-muted-foreground">{off} مقفولة</div>
              <div className="mt-1 flex justify-center gap-1"><button type="button" className="text-[11px] text-primary underline" onClick={() => setColumn(t.id, true)}>فتح الكل</button><button type="button" className="text-[11px] text-destructive underline" onClick={() => setColumn(t.id, false)}>قفل الإدارة</button></div>
            </th>; })}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => [
            <tr key={g} className="bg-muted/40"><td colSpan={list.length + 1} className="sticky start-0 p-2 text-xs font-semibold text-primary">{g}</td></tr>,
            ...rows.filter((c) => c.group === g).map((c) => <tr key={c.key} className="border-b last:border-0">
              <td className={`sticky start-0 bg-card p-2 ${c.parent ? "ps-6 text-muted-foreground" : ""}`}>{c.label}</td>
              {list.map((t) => { const b = draft[t.id] ?? []; const parentOff = !!c.parent && b.includes(c.parent); return <td key={t.id} className="p-2 text-center">
                <Switch checked={!b.includes(c.key)} disabled={parentOff || save.isPending} onCheckedChange={(v) => set(t.id, c.key, v)} aria-label={`${c.label} — ${t.name}`} />
              </td>; })}
            </tr>),
          ])}
        </tbody>
      </table>
    </div>}
  </Card>;
}
