import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, MapPin, Search, UserPlus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDepartments, useEmployees, useSites } from "@/hooks/use-hr-data";
import { usePolicyFor } from "@/hooks/use-work-policies";

type Mode = "department" | "site" | "employee";
const fmt = (n: number) => n.toLocaleString("ar-EG");

/** Link a work policy to departments (their sub-departments follow), branches or single employees. */
export function PolicyLinksDialog({ policy, onClose }: { policy: { id: string; name: string } | null; onClose: () => void }) {
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const { data: emps } = useEmployees();
  const { policies, policyIdFor } = usePolicyFor();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("department");
  const [q, setQ] = useState("");
  const nameOf = useMemo(() => new Map(policies.map((p) => [p.id, p.name])), [policies]);
  const active = useMemo(() => (emps ?? []).filter((e) => e.is_active), [emps]);
  const covered = policy ? active.filter((e) => policyIdFor(e) === policy.id).length : 0;

  const tree = useMemo(() => {
    const list = depts ?? [];
    const out: { d: (typeof list)[number]; depth: number }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const d of list.filter((x) => (x.parent_id ?? null) === parent)) {
        out.push({ d, depth });
        if (depth < 10) walk(d.id, depth + 1);
      }
    };
    walk(null, 0);
    for (const d of list) if (!out.some((o) => o.d.id === d.id)) out.push({ d, depth: 0 });
    return out;
  }, [depts]);

  const link = useMutation({
    mutationFn: async ({ table, ids, value }: { table: "hr_departments" | "hr_sites" | "profiles"; ids: string[]; value: string | null }) => {
      const { error } = await supabase.from(table).update({ work_policy_id: value }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: (_, v) => {
      toast.success(v.value ? "اتربطت بالسياسة" : "اتشالت من السياسة");
      qc.invalidateQueries({ queryKey: [v.table === "profiles" ? "employees" : v.table] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!policy) return null;
  const Row = ({ label, sub, current, onToggle, indent = 0 }: { label: string; sub?: string; current: string | null | undefined; onToggle: (on: boolean) => void; indent?: number }) => {
    const mine = current === policy.id;
    return (
      <div className="flex items-center gap-2 px-3 py-2 text-sm" style={{ paddingInlineStart: 12 + indent * 18 }}>
        <span className="flex-1">{label}{sub && <span className="ms-2 text-xs text-muted-foreground">{sub}</span>}</span>
        {current && !mine && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{nameOf.get(current)}</span>}
        <Button size="sm" variant={mine ? "outline" : "default"} className="h-7 px-2.5 text-xs" disabled={link.isPending} onClick={() => onToggle(!mine)}>
          {mine ? "شيل" : "اربط"}
        </Button>
      </div>
    );
  };
  const empMatches = active.filter((e) => q.trim() && (e.full_name.includes(q.trim()) || e.employee_code.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 50);
  const direct = active.filter((e) => e.work_policy_id === policy.id);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-w-2xl">
        <DialogHeader><DialogTitle>ربط سياسة «{policy.name}»</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">
          الأولوية: الموظف نفسه ← إدارته (أو الإدارة الأكبر منها) ← فرعه ← السياسة العامة للشركة. السياسة دي بتطبق دلوقتي على <b className="num text-foreground">{fmt(covered)}</b> موظف نشط.
        </p>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {([["department", "إدارات", Building2], ["site", "فروع", MapPin], ["employee", "موظفين", UserPlus]] as const).map(([m, label, Icon]) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium ${mode === m ? "bg-card shadow-card" : "text-muted-foreground"}`}>
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] divide-y overflow-y-auto rounded-lg border">
          {mode === "department" && tree.map(({ d, depth }) => (
            <Row key={d.id} label={d.name} indent={depth} current={d.work_policy_id}
              sub={`${fmt(active.filter((e) => e.department_id === d.id).length)} موظف`}
              onToggle={(on) => link.mutate({ table: "hr_departments", ids: [d.id], value: on ? policy.id : null })} />
          ))}
          {mode === "department" && !tree.length && <p className="p-4 text-center text-xs text-muted-foreground">لا توجد إدارات</p>}
          {mode === "site" && (sites ?? []).map((s) => (
            <Row key={s.id} label={s.name} current={s.work_policy_id}
              sub={`${fmt(active.filter((e) => e.site_id === s.id).length)} موظف`}
              onToggle={(on) => link.mutate({ table: "hr_sites", ids: [s.id], value: on ? policy.id : null })} />
          ))}
          {mode === "site" && !(sites ?? []).length && <p className="p-4 text-center text-xs text-muted-foreground">لا توجد فروع</p>}
          {mode === "employee" && (
            <div className="space-y-2 p-3">
              <div className="relative">
                <Search className="absolute end-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود لربط موظف بعينه" className="pe-9" />
              </div>
              <div className="divide-y rounded-lg border">
                {empMatches.map((e) => (
                  <Row key={e.id} label={e.full_name} sub={e.employee_code} current={e.work_policy_id}
                    onToggle={(on) => link.mutate({ table: "profiles", ids: [e.id], value: on ? policy.id : null })} />
                ))}
                {q.trim() && !empMatches.length && <p className="p-3 text-center text-xs text-muted-foreground">مفيش موظفين مطابقين</p>}
              </div>
              <div className="pt-2 text-xs font-semibold">مربوطين بالسياسة مباشرة ({fmt(direct.length)})</div>
              <div className="divide-y rounded-lg border">
                {direct.map((e) => (
                  <div key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="num text-xs text-muted-foreground">{e.employee_code}</span>
                    <span className="flex-1">{e.full_name}</span>
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`شيل ${e.full_name} من السياسة`} onClick={() => link.mutate({ table: "profiles", ids: [e.id], value: null })}>
                      <X className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
                {!direct.length && <p className="p-3 text-center text-xs text-muted-foreground">مفيش</p>}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
