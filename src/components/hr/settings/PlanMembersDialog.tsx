import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, MapPin, Search, UserPlus, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDepartments, useEmployees, useSites } from "@/hooks/use-hr-data";
import { departmentWithChildren } from "@/lib/pay-plan-rules";

type Plan = { id: string; plan_no: number; name: string };
type Mode = "employee" | "department" | "site";
const selectCls = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const fmt = (n: number) => n.toLocaleString("ar-EG");

/** Inside a pay plan: link employees one by one, a whole department (with its sub-departments) or a whole branch. */
export function PlanMembersDialog({ plan, plans, onClose }: { plan: Plan | null; plans: Plan[]; onClose: () => void }) {
  const { data: emps } = useEmployees();
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("employee");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [dept, setDept] = useState("");
  const [withChildren, setWithChildren] = useState(true);
  const [site, setSite] = useState("");
  const [memberQ, setMemberQ] = useState("");

  const active = useMemo(() => (emps ?? []).filter((e) => e.is_active), [emps]);
  const planName = useMemo(() => new Map(plans.map((p) => [p.id, `${p.plan_no} — ${p.name}`])), [plans]);
  const members = active.filter((e) => plan && e.pay_plan_id === plan.id);
  const match = (e: (typeof active)[number], s: string) => !s || e.full_name.includes(s) || e.employee_code.toLowerCase().includes(s.toLowerCase());

  const candidates = useMemo(() => {
    if (!plan) return [];
    if (mode === "employee") return active.filter((e) => e.pay_plan_id !== plan.id && match(e, q.trim()));
    if (mode === "department") {
      if (!dept) return [];
      const ids = withChildren ? departmentWithChildren(dept, depts ?? []) : new Set([dept]);
      return active.filter((e) => e.pay_plan_id !== plan.id && e.department_id && ids.has(e.department_id));
    }
    if (!site) return [];
    return active.filter((e) => e.pay_plan_id !== plan.id && e.site_id === site);
  }, [plan, mode, active, q, dept, withChildren, depts, site]);

  const targets = mode === "employee" ? candidates.filter((e) => picked.has(e.id)) : candidates;
  const moving = targets.filter((e) => e.pay_plan_id).length;

  const link = useMutation({
    mutationFn: async ({ ids, planId }: { ids: string[]; planId: string | null }) => {
      for (let i = 0; i < ids.length; i += 200) {
        const { error } = await supabase.from("profiles").update({ pay_plan_id: planId }).in("id", ids.slice(i, i + 200));
        if (error) throw error;
      }
      return ids.length;
    },
    onSuccess: (n, v) => {
      toast.success(v.planId ? `اتربط ${fmt(n)} موظف بالخطة` : "اتشال الموظف من الخطة");
      setPicked(new Set());
      qc.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const shownMembers = members.filter((e) => match(e, memberQ.trim()));

  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-w-3xl">
        <DialogHeader><DialogTitle>موظفو خطة {plan ? `${plan.plan_no} — ${plan.name}` : ""}</DialogTitle></DialogHeader>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <div className="text-sm font-semibold">اربط موظفين بالخطة</div>
            <div className="flex gap-1 rounded-lg bg-muted p-1">
              {([["employee", "موظفين", UserPlus], ["department", "إدارة", Building2], ["site", "فرع", MapPin]] as const).map(([m, label, Icon]) => (
                <button key={m} type="button" onClick={() => setMode(m)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium ${mode === m ? "bg-card shadow-card" : "text-muted-foreground"}`}>
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>

            {mode === "employee" && (
              <>
                <div className="relative">
                  <Search className="absolute end-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود" className="pe-9" />
                </div>
                <div className="max-h-64 divide-y overflow-y-auto rounded-lg border">
                  {candidates.slice(0, 80).map((e) => (
                    <label key={e.id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50">
                      <input type="checkbox" checked={picked.has(e.id)} onChange={() => toggle(e.id)} />
                      <span className="num text-xs text-muted-foreground">{e.employee_code}</span>
                      <span className="flex-1">{e.full_name}</span>
                      {e.pay_plan_id && <span className="text-[11px] text-muted-foreground">خطة {planName.get(e.pay_plan_id)?.split(" — ")[0]}</span>}
                    </label>
                  ))}
                  {!candidates.length && <p className="p-4 text-center text-xs text-muted-foreground">مفيش موظفين مطابقين</p>}
                </div>
              </>
            )}
            {mode === "department" && (
              <>
                <select className={selectCls} value={dept} onChange={(e) => setDept(e.target.value)}>
                  <option value="">اختر الإدارة</option>
                  {(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={withChildren} onChange={(e) => setWithChildren(e.target.checked)} /> تشمل الأقسام التابعة لها
                </label>
              </>
            )}
            {mode === "site" && (
              <select className={selectCls} value={site} onChange={(e) => setSite(e.target.value)}>
                <option value="">اختر الفرع</option>
                {(sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}

            {mode !== "employee" && (dept || site) && (
              <p className="text-sm">{fmt(candidates.length)} موظف نشط هيتربطوا بالخطة.</p>
            )}
            {moving > 0 && <p className="text-xs text-gold">منهم {fmt(moving)} على خطة تانية وهيتنقلوا للخطة دي.</p>}
            <Button className="w-full" disabled={!targets.length || link.isPending} onClick={() => plan && link.mutate({ ids: targets.map((e) => e.id), planId: plan.id })}>
              <UserPlus className="h-4 w-4" /> {link.isPending ? "جارٍ الربط…" : `اربط ${fmt(targets.length)} موظف`}
            </Button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4" /> على الخطة دلوقتي</div>
              <span className="num rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">{fmt(members.length)}</span>
            </div>
            <Input value={memberQ} onChange={(e) => setMemberQ(e.target.value)} placeholder="بحث في موظفي الخطة" />
            <div className="max-h-80 divide-y overflow-y-auto rounded-lg border">
              {shownMembers.map((e) => (
                <div key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="num text-xs text-muted-foreground">{e.employee_code}</span>
                  <span className="flex-1">{e.full_name}</span>
                  <span className="text-[11px] text-muted-foreground">{e.department_name ?? ""}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`شيل ${e.full_name} من الخطة`} disabled={link.isPending}
                    onClick={() => link.mutate({ ids: [e.id], planId: null })}>
                    <X className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
              {!shownMembers.length && <p className="p-4 text-center text-xs text-muted-foreground">لسه مفيش موظفين على الخطة</p>}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
