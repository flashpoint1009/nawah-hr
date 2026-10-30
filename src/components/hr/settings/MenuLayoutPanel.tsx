import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Eye, ListTree, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { useMenuLayouts } from "@/hooks/use-menu-layout";
import { useSubscription } from "@/hooks/use-subscription";
import { listStaffRoles } from "@/lib/hr-staff.functions";
import { saveMenuLayout } from "@/lib/menu-layout.functions";
import { defaultMenu, MENU_ITEMS, moveItem, reorder, resolveMenu, validateMenu, visibleMenu, type MenuSection } from "@/lib/menu-layout";
import { screenAllowed } from "@/lib/screen-access";
import { canAccessApprovals } from "@/lib/role-rules";

export function MenuLayoutPanel() {
  const { data: me } = useMe();
  const subscription = useSubscription();
  const layouts = useMenuLayouts();
  const list = useServerFn(listStaffRoles);
  const saveFn = useServerFn(saveMenuLayout);
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ["staff-roles"], queryFn: () => list(), enabled: !!me?.isMaster });
  const [target, setTarget] = useState("");
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(false);
  const company = layouts.data?.find(r => r.userId === null)?.sections ?? null;
  const saved = layouts.data?.find(r => r.userId === (target || null))?.sections ?? null;
  const effective = target ? resolveMenu(saved, company) : resolveMenu(null, company);
  const [draft, setDraft] = useState<MenuSection[]>(defaultMenu);
  const source = JSON.stringify(effective);
  useEffect(() => { setDraft(JSON.parse(source)); }, [source, target, me?.tenantId]);
  useEffect(() => { setTarget(""); }, [me?.tenantId]);
  const employee = staff.data?.find(p => p.id === target);
  const ctx = employee ? { roles: employee.roles, canApprove: canAccessApprovals(employee.roles, employee.canApprove), isMaster: employee.id === me?.user.id } : me;
  const allowed = (key: string) => key === "/m" || !!ctx && screenAllowed(key, ctx, employee?.screens ?? (target ? null : me?.screens ?? null), subscription.has);
  const filteredPreview = visibleMenu(draft, allowed);
  const mutation = useMutation({
    mutationFn: (sections: MenuSection[] | null) => saveFn({ data: { userId: target || null, sections } }),
    onSuccess: () => { toast.success("تم حفظ تنظيم القوائم"); qc.invalidateQueries({ queryKey: ["menu-layouts"] }); },
    onError: (e) => toast.error(e.message),
  });
  if (!me?.isMaster) return null;
  const assigned = new Set(draft.flatMap(s => s.items));
  const dirty = JSON.stringify(draft) !== source;
  const patch = (id: string, update: Partial<MenuSection>) => setDraft(prev => prev.map(s => s.id === id ? { ...s, ...update } : s));
  return <section className="space-y-5" aria-label="تنظيم القوائم">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ListTree className="h-5 w-5 text-primary" /> تنظيم القوائم</h2>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setPreview(true)}><Eye className="h-4 w-4" /> معاينة</Button>
        <Button variant="outline" disabled={!saved || mutation.isPending} onClick={() => mutation.mutate(null)}><RotateCcw className="h-4 w-4" /> {target ? "اتباع قائمة الشركة" : "استعادة الأصل"}</Button>
        <Button disabled={!dirty || !validateMenu(draft) || mutation.isPending || layouts.isPending || layouts.isError} onClick={() => mutation.mutate(draft)}><Save className="h-4 w-4" /> {mutation.isPending ? "جارٍ الحفظ…" : "حفظ القوائم"}</Button>
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="menu-target">القائمة الخاصة بـ</Label><select id="menu-target" className="h-10 w-full rounded-lg border bg-background px-3 text-sm" value={target} onChange={e => setTarget(e.target.value)}><option value="">الشركة — القائمة الافتراضية</option>{staff.data?.map(p => <option key={p.id} value={p.id}>{p.full_name} — {p.employee_code}</option>)}</select></div>
      <div className="space-y-2"><Label htmlFor="menu-search">الشاشات</Label><Input id="menu-search" placeholder="بحث عن شاشة…" value={search} onChange={e => setSearch(e.target.value)} /></div>
    </div>
    <div className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-lg bg-secondary px-3 py-1 text-primary">{target ? saved ? "قائمة مخصصة للموظف" : "يتبع قائمة الشركة" : "القائمة الافتراضية للشركة"}</span>{dirty && <span className="text-gold">تعديلات غير محفوظة</span>}</div>
    {(layouts.isError || staff.isError) && <p role="alert" className="text-destructive">تعذر تحميل القوائم أو الموظفين. <Button variant="link" onClick={() => { layouts.refetch(); staff.refetch(); }}>إعادة المحاولة</Button></p>}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        {draft.map((section, index) => <div key={section.id} className="rounded-lg border bg-card p-3">
          <div className="flex items-center gap-2">
            <Input aria-label={`اسم القائمة ${index + 1}`} maxLength={60} value={section.title} onChange={e => patch(section.id, { title: e.target.value })} className="min-w-0 flex-1 font-semibold" />
            <Button variant="ghost" size="icon" title="نقل القائمة لأعلى" aria-label={`نقل القائمة ${index + 1} لأعلى`} disabled={index === 0} onClick={() => setDraft(prev => reorder(prev, index, -1))}><ArrowUp className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" title="نقل القائمة لأسفل" aria-label={`نقل القائمة ${index + 1} لأسفل`} disabled={index === draft.length - 1} onClick={() => setDraft(prev => reorder(prev, index, 1))}><ArrowDown className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" title="حذف القائمة وإلغاء تسكين شاشاتها" aria-label={`حذف القائمة ${index + 1}`} disabled={draft.length === 1} onClick={() => setDraft(prev => prev.filter(s => s.id !== section.id))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
          <div className="mt-2 divide-y">{section.items.map((key, itemIndex) => <div key={key} className="flex flex-wrap items-center gap-2 py-2">
            <span className={`min-w-0 flex-1 text-sm ${target && !allowed(key) ? "text-muted-foreground" : ""}`}>{MENU_ITEMS.find(c => c.key === key)?.label}{target && !allowed(key) && <span className="ms-2 text-xs">غير متاح لدوره</span>}</span>
            <select aria-label={`تسكين ${key}`} value={section.id} onChange={e => setDraft(prev => moveItem(prev, key, e.target.value))} className="h-8 max-w-40 rounded border bg-background px-2 text-xs">{draft.map(s => <option key={s.id} value={s.id}>{s.title || "بدون اسم"}</option>)}</select>
            <Button variant="ghost" size="icon" title="الشاشة لأعلى" aria-label={`نقل ${key} لأعلى`} disabled={itemIndex === 0} onClick={() => patch(section.id, { items: reorder(section.items, itemIndex, -1) })}><ArrowUp className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="icon" title="الشاشة لأسفل" aria-label={`نقل ${key} لأسفل`} disabled={itemIndex === section.items.length - 1} onClick={() => patch(section.id, { items: reorder(section.items, itemIndex, 1) })}><ArrowDown className="h-3.5 w-3.5" /></Button>
            <Button variant="ghost" size="icon" title="إلغاء التسكين" aria-label={`إلغاء تسكين ${key}`} onClick={() => patch(section.id, { items: section.items.filter(k => k !== key) })}><Trash2 className="h-3.5 w-3.5 text-muted-foreground" /></Button>
          </div>)}</div>
        </div>)}
        <Button variant="outline" disabled={draft.length >= 30} onClick={() => setDraft(prev => [...prev, { id: crypto.randomUUID(), title: "قائمة جديدة", items: [] }])}><Plus className="h-4 w-4" /> قائمة جديدة</Button>
      </div>
      <div className="min-w-0 space-y-2 xl:sticky xl:top-24"><h3 className="font-semibold">شاشات غير مسكّنة</h3>{MENU_ITEMS.filter(c => !assigned.has(c.key) && c.label.includes(search)).map(c => <div key={c.key} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3"><span className="text-sm">{c.label}</span><select aria-label={`إضافة ${c.key}`} value="" onChange={e => setDraft(prev => moveItem(prev, c.key, e.target.value))} className="h-8 max-w-36 rounded border bg-background text-xs"><option value="" disabled>تسكين في…</option>{draft.map(s => <option key={s.id} value={s.id}>{s.title || "بدون اسم"}</option>)}</select></div>)}{MENU_ITEMS.every(c => assigned.has(c.key)) && <p className="text-sm text-muted-foreground">كل الشاشات مسكّنة.</p>}</div>
    </div>
    <Dialog open={preview} onOpenChange={setPreview}><DialogContent dir="rtl" className="max-h-[80vh] overflow-y-auto"><DialogHeader><DialogTitle>قائمة {employee?.full_name ?? "حساب ماستر"} — معاينة</DialogTitle></DialogHeader><div className="space-y-4">{filteredPreview.map(s => <div key={s.id}><h3 className="mb-2 font-semibold text-primary">{s.title}</h3>{s.items.map(key => <div key={key} className="border-b py-2 text-sm">{MENU_ITEMS.find(c => c.key === key)?.label}</div>)}</div>)}{!filteredPreview.length && <p className="text-muted-foreground">لا توجد شاشات متاحة في هذه القائمة.</p>}</div></DialogContent></Dialog>
  </section>;
}