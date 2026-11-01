import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Lock, RotateCcw, Save } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SCREEN_CHOICES, SCREEN_TEMPLATES, masterOnlyScreen, screenAllowed, withinRole } from "@/lib/screen-access";
import { useMe } from "@/hooks/use-me";
import { saveStaffScreens } from "@/lib/screen-access.functions";
import { useSubscription } from "@/hooks/use-subscription";
import { canAccessApprovals } from "@/lib/role-rules";
import { EmployeePreviewDialog } from "./EmployeePreviewDialog";

export type ScreenStaff = { id: string; full_name: string; roles: string[]; canApprove: boolean; screens: string[] | null };
export function StaffScreensDialog({ staff, onClose }: { staff: ScreenStaff; onClose: () => void }) {
  const sub = useSubscription();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const actorMaster = me?.isMaster === true;
  const blocked = me?.blocked ?? [];
  const ctx = { roles: staff.roles, canApprove: canAccessApprovals(staff.roles, staff.canApprove), blocked };
  const grantable = (key: string) => screenAllowed(key, ctx, null, sub.has) && (actorMaster || !masterOnlyScreen(key));
  const defaults = SCREEN_CHOICES.filter((c) => grantable(c.key)).map((c) => c.key);
  const applyTemplate = (id: string) => {
    const t = SCREEN_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    const keys = SCREEN_CHOICES.filter((c) => t.pick(c) && grantable(c.key)).map((c) => c.key);
    setSelected(keys.filter((k) => { const parent = SCREEN_CHOICES.find((c) => c.key === k)?.parent; return !parent || keys.includes(parent); }));
    setInherit(false);
  };
  const [selected, setSelected] = useState<string[]>(staff.screens ?? defaults);
  const [inherit, setInherit] = useState(staff.screens === null);
  const [preview, setPreview] = useState(false);
  const save = useMutation({
    mutationFn: () => saveStaffScreens({ data: { userId: staff.id, screens: inherit ? null : selected } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["staff-roles"] }); await qc.invalidateQueries({ queryKey: ["me"] }); toast.success("تم حفظ الشاشات المتاحة للموظف"); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  const toggle = (key: string, checked: boolean) => {
    setInherit(false);
    setSelected((old) => {
      if (!checked) return old.filter((x) => x !== key && SCREEN_CHOICES.find((c) => c.key === x)?.parent !== key);
      const parent = SCREEN_CHOICES.find((c) => c.key === key)?.parent;
      return [...new Set([...old, key, ...(parent ? [parent] : [])])];
    });
  };
  return <><Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent dir="rtl" className="flex max-h-[90dvh] max-w-3xl flex-col overflow-hidden">
      <DialogHeader><DialogTitle>الشاشات والتقارير — {staff.full_name}</DialogTitle></DialogHeader>
      <div className="rounded-xl border bg-muted/30 p-3">
        <p className="mb-2 text-xs font-semibold text-primary">قوالب جاهزة — اختر قالبًا ثم عدّل عليه</p>
        <div className="grid gap-2 sm:grid-cols-4">
          {SCREEN_TEMPLATES.map((t) => <button key={t.id} type="button" onClick={() => applyTemplate(t.id)} className="rounded-lg border bg-card p-2 text-start text-sm transition hover:border-primary hover:bg-primary/5"><span className="block font-semibold">{t.label}</span><span className="block text-[11px] text-muted-foreground">{t.hint}</span></button>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        <Button size="sm" variant="outline" onClick={() => { setSelected(defaults); setInherit(false); }}>تحديد المتاح للدور</Button>
        <Button size="sm" variant="outline" onClick={() => { setSelected([]); setInherit(false); }}>إلغاء التحديد</Button>
        <Button size="sm" variant="ghost" onClick={() => { setSelected(defaults); setInherit(true); }}><RotateCcw className="h-4 w-4" /> الافتراضي حسب الدور</Button>
        <Button size="sm" variant="outline" onClick={() => setPreview(true)}><Eye className="h-4 w-4" /> معاينة قبل الحفظ</Button>
        <span className="text-xs text-muted-foreground">{inherit ? "افتراضي حسب الدور" : `${selected.filter((k) => screenAllowed(k, ctx, selected, sub.has)).length} اختيار مفعّل`}</span>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-2">
        {[...new Set(SCREEN_CHOICES.map((c) => c.group))].map((group) => <section key={group}>
          <h3 className="mb-2 text-sm font-semibold text-primary">{group}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {SCREEN_CHOICES.filter((c) => c.group === group).map((choice) => {
              const roleOk = withinRole(choice, ctx);
              const allowed = grantable(choice.key);
              const reason = !roleOk ? "خارج صلاحيات الدور" : blocked.includes(choice.key) ? "مقفولة على مستوى الشركة" : masterOnlyScreen(choice.key) && !actorMaster ? "حصرية لإدارة نواة" : "غير مشمولة في باقة الشركة";
              return <label key={choice.key} className={`flex items-start gap-2 rounded-md border p-3 text-sm ${allowed ? "cursor-pointer bg-card" : "bg-muted/40 text-muted-foreground"}`}>
                <Checkbox checked={allowed && selected.includes(choice.key)} disabled={!allowed || save.isPending} onCheckedChange={(checked) => toggle(choice.key, checked === true)} aria-label={choice.label} />
                <span className="min-w-0 flex-1"><span className="block">{choice.label}</span>{!allowed && <span className="mt-1 block text-[11px]">{reason}</span>}</span>
                {!allowed && <Lock className="h-3.5 w-3.5 shrink-0" />}
              </label>;
            })}
          </div>
        </section>)}
      </div>
      <div className="flex justify-end gap-2 border-t pt-3"><Button variant="outline" onClick={onClose}>إلغاء</Button><Button disabled={save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : "حفظ الصلاحيات"}</Button></div>
    </DialogContent>
  </Dialog>{preview && <EmployeePreviewDialog staff={{ ...staff, screens: inherit ? null : selected }} draft onClose={() => setPreview(false)} />}</>;
}