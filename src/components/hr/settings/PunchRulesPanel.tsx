import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Fingerprint, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PUNCH_MODE_LABELS, type PunchMode } from "@/lib/gps-attendance";

type Rule = { user_id: string; mode: PunchMode; site_id: string | null; zone_lat: number | null; zone_lng: number | null; zone_radius_m: number | null };
type Emp = { id: string; full_name: string; employee_code: string; job_title: string };

/** HR chooses, per employee, where the phone fingerprint is accepted from (or exempts them). */
export function PunchRulesPanel() {
  const { data: me } = useMe();
  const tenantId = me?.profile?.tenant_id;
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Emp | null>(null);

  const data = useQuery({
    queryKey: ["punch_rules", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const [emps, rules, sites] = await Promise.all([
        supabase.from("profiles").select("id, full_name, employee_code, job_title").eq("tenant_id", tenantId!).eq("is_active", true).order("full_name"),
        supabase.from("hr_punch_rules").select("user_id, mode, site_id, zone_lat, zone_lng, zone_radius_m").eq("tenant_id", tenantId!),
        supabase.from("hr_sites").select("id, name").eq("tenant_id", tenantId!).eq("is_active", true).order("name"),
      ]);
      if (emps.error) throw emps.error;
      return {
        emps: (emps.data ?? []) as Emp[],
        rules: new Map(((rules.data ?? []) as Rule[]).map((r) => [r.user_id, r])),
        sites: sites.data ?? [],
      };
    },
  });

  const list = useMemo(() => {
    const s = q.trim();
    return (data.data?.emps ?? []).filter((e) => !s || e.full_name.includes(s) || e.employee_code.includes(s));
  }, [data.data, q]);

  const siteName = (id: string | null) => data.data?.sites.find((s) => s.id === id)?.name ?? "";

  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold"><Fingerprint className="h-5 w-5 text-primary" /> قواعد البصمة لكل موظف</h3>
          <p className="text-sm text-muted-foreground">حدد كل موظف يبصم من فين: موقع محدد، منطقة، أي مكان، أو معفى. اللي من غير قاعدة يبصم من أي موقع للشركة.</p>
        </div>
        <div className="relative w-64">
          <Search className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود" className="pr-9" />
        </div>
      </div>
      <div className="max-h-[480px] divide-y overflow-auto rounded-xl border">
        {list.map((e) => {
          const r = data.data?.rules.get(e.id);
          const mode = r?.mode ?? "company";
          return (
            <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <div className="truncate font-medium">{e.full_name}</div>
                <div className="text-xs text-muted-foreground">{e.employee_code} · {e.job_title}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={mode === "company" ? "secondary" : mode === "exempt" ? "outline" : "default"}>
                  {PUNCH_MODE_LABELS[mode]}{mode === "site" ? ` — ${siteName(r?.site_id ?? null)}` : mode === "zone" ? ` — ${r?.zone_radius_m}م` : ""}
                </Badge>
                <Button size="sm" variant="ghost" onClick={() => setEditing(e)}>تعديل</Button>
              </div>
            </div>
          );
        })}
        {!data.isLoading && !list.length && <p className="p-6 text-center text-sm text-muted-foreground">لا يوجد موظفون</p>}
      </div>
      {editing && tenantId && (
        <RuleDialog
          emp={editing}
          tenantId={tenantId}
          rule={data.data?.rules.get(editing.id)}
          sites={data.data?.sites ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["punch_rules"] }); }}
        />
      )}
    </section>
  );
}

function RuleDialog({ emp, tenantId, rule, sites, onClose, onSaved }: {
  emp: Emp; tenantId: string; rule: Rule | undefined; sites: { id: string; name: string }[]; onClose: () => void; onSaved: () => void;
}) {
  const [mode, setMode] = useState<PunchMode>(rule?.mode ?? "company");
  const [siteId, setSiteId] = useState(rule?.site_id ?? "");
  const [lat, setLat] = useState(rule?.zone_lat?.toString() ?? "");
  const [lng, setLng] = useState(rule?.zone_lng?.toString() ?? "");
  const [radius, setRadius] = useState(rule?.zone_radius_m?.toString() ?? "1000");

  const save = useMutation({
    mutationFn: async () => {
      if (mode === "company") {
        const { error } = await supabase.from("hr_punch_rules").delete().eq("user_id", emp.id);
        if (error) throw error;
        return;
      }
      if (mode === "site" && !siteId) throw new Error("اختر الموقع");
      const zl = Number(lat), zg = Number(lng), zr = Number(radius);
      if (mode === "zone" && (!lat || !lng || !Number.isFinite(zl) || !Number.isFinite(zg) || zr < 50 || zr > 50000)) throw new Error("أدخل إحداثيات صحيحة ونصف قطر بين 50 و50000 متر");
      const { error } = await supabase.from("hr_punch_rules").upsert({
        user_id: emp.id, tenant_id: tenantId, mode,
        site_id: mode === "site" ? siteId : null,
        zone_lat: mode === "zone" ? zl : null, zone_lng: mode === "zone" ? zg : null, zone_radius_m: mode === "zone" ? zr : null,
      }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("اتحفظت قاعدة البصمة"); onSaved(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl">
        <DialogHeader><DialogTitle>بصمة {emp.full_name}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <Select value={mode} onValueChange={(v) => setMode(v as PunchMode)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(PUNCH_MODE_LABELS) as PunchMode[]).map((m) => <SelectItem key={m} value={m}>{PUNCH_MODE_LABELS[m]}</SelectItem>)}
            </SelectContent>
          </Select>
          {mode === "site" && (
            <Select value={siteId} onValueChange={setSiteId}>
              <SelectTrigger><SelectValue placeholder="اختر الموقع" /></SelectTrigger>
              <SelectContent>{sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {mode === "zone" && (
            <div className="grid grid-cols-3 gap-2">
              <Input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="خط العرض" inputMode="decimal" />
              <Input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="خط الطول" inputMode="decimal" />
              <Input value={radius} onChange={(e) => setRadius(e.target.value)} placeholder="نصف القطر (م)" inputMode="numeric" />
            </div>
          )}
          {mode === "anywhere" && <p className="text-sm text-muted-foreground">البصمة تتقبل من أي مكان، والموقع بيتسجل مع كل بصمة.</p>}
          {mode === "exempt" && <p className="text-sm text-muted-foreground">الموظف مش هيقدر يبصم من الموبايل ومش مطلوب منه.</p>}
        </div>
        <DialogFooter><Button onClick={() => save.mutate()} disabled={save.isPending}>حفظ</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
