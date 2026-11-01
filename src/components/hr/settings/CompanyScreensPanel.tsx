import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, Save } from "lucide-react";
import { Card } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { SCREEN_CHOICES } from "@/lib/screen-access";
import { saveCompanyScreens } from "@/lib/screen-access.functions";

/** Master-only: switch whole screens off for the current company. HR then distributes only what stays on. */
export function CompanyScreensPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [blocked, setBlocked] = useState<string[]>([]);
  useEffect(() => { setBlocked(me?.blocked ?? []); }, [me?.blocked, me?.tenantId]);
  const save = useMutation({
    mutationFn: () => saveCompanyScreens({ data: { tenantId: me?.tenantId as string, blocked } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["me"] }); await qc.invalidateQueries({ queryKey: ["staff-roles"] }); toast.success("تم حفظ شاشات الشركة"); },
    onError: (e) => toast.error(e.message),
  });
  if (!me?.isMaster || !me.tenantId) return null;
  const toggle = (key: string, on: boolean) => setBlocked((old) => {
    const children = SCREEN_CHOICES.filter((c) => c.parent === key).map((c) => c.key);
    return on ? old.filter((k) => k !== key) : [...new Set([...old, key, ...children])];
  });
  return <Card className="mb-4 p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="flex items-center gap-2 font-semibold"><Ban className="h-4 w-4 text-primary" /> شاشات الشركة المتاحة</h3>
        <p className="text-xs text-muted-foreground">أي شاشة تقفلها هنا تختفي من الشركة كلها، ومدير الموارد يوزّع على موظفيه من الشاشات المفتوحة فقط.</p></div>
      <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{blocked.length} مقفولة</span>
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : "حفظ"}</Button></div>
    </div>
    <div className="space-y-4">
      {[...new Set(SCREEN_CHOICES.map((c) => c.group))].map((group) => <section key={group}>
        <h4 className="mb-2 text-xs font-semibold text-primary">{group}</h4>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCREEN_CHOICES.filter((c) => c.group === group).map((c) => {
            const parentOff = !!c.parent && blocked.includes(c.parent);
            const on = !blocked.includes(c.key);
            return <label key={c.key} className={`flex items-center justify-between gap-2 rounded-md border p-2 text-sm ${on ? "bg-card" : "bg-muted/40 text-muted-foreground"}`}>
              <span className="min-w-0">{c.label}</span>
              <Switch checked={on} disabled={parentOff || save.isPending} onCheckedChange={(v) => toggle(c.key, v)} aria-label={c.label} />
            </label>;
          })}
        </div>
      </section>)}
    </div>
  </Card>;
}
