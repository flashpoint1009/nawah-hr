import { useState } from "react";
import { Eye, Fingerprint, Lock, Monitor, PanelsTopLeft, ShieldCheck, Smartphone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/use-subscription";
import { useMe } from "@/hooks/use-me";
import { canManageScreens } from "@/lib/screen-access";
import { employeePreview, type PreviewReason } from "@/lib/employee-preview";
import type { ScreenStaff } from "./StaffScreensDialog";
import logo from "@/assets/nawah-logo.png";

const REASONS: Record<PreviewReason, string> = { allowed: "متاح", role: "خارج صلاحيات الدور", plan: "غير مشمول في باقة الشركة", selection: "غير مختار للموظف", parent: "الشاشة الرئيسية غير متاحة" };

export function EmployeePreviewDialog({ staff, draft = false, onClose }: { staff: ScreenStaff; draft?: boolean; onClose: () => void }) {
  const { data: me } = useMe();
  const subscription = useSubscription();
  const [view, setView] = useState<"portal" | "screens">("portal");
  const [active, setActive] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  if (!canManageScreens(me?.roles ?? [], me?.isMaster)) return null;
  const model = employeePreview(staff, subscription.has);
  const available = model.screens.filter((s) => s.allowed);
  const self = available.filter((s) => s.group === "خدماتي");
  const chosen = available.find((s) => s.key === active);
  const groups = [...new Set(model.screens.map((s) => s.group))];
  return <Dialog open onOpenChange={(open) => !open && onClose()}>
    <DialogContent dir="rtl" className="flex max-h-[92dvh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
      <DialogHeader className="border-b p-5 pe-12 text-start">
        <DialogTitle className="flex items-center gap-2"><Eye className="h-5 w-5 text-primary" /> المعاينة بعين الموظف — {staff.full_name}</DialogTitle>
        <DialogDescription>{draft ? "اختيارات قبل الحفظ" : "الصلاحيات المحفوظة"} · معاينة الشاشات فقط · لا تظهر بيانات الموظف الخاصة ولا تُنفّذ عمليات باسمه</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-5 py-3">
        <div className="flex gap-2" role="group" aria-label="نوع المعاينة">
          <Button size="sm" variant={view === "portal" ? "default" : "outline"} aria-pressed={view === "portal"} onClick={() => { setView("portal"); setActive(null); }}><Smartphone className="h-4 w-4" /> خدماتي</Button>
          <Button size="sm" variant={view === "screens" ? "default" : "outline"} aria-pressed={view === "screens"} onClick={() => { setView("screens"); setActive(null); }}><Monitor className="h-4 w-4" /> الشاشات والتقارير</Button>
        </div>
        <span className="text-xs text-muted-foreground">{available.length} متاح · {model.screens.length - available.length} غير متاح</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {subscription.isPending ? <p role="status">جارٍ تحميل صلاحيات الشركة…</p> : subscription.isError ? <p role="alert" className="text-destructive">تعذر تحميل صلاحيات الشركة. أغلق المعاينة وحاول مجددًا.</p> : view === "portal" ? <div className="mx-auto max-w-md">
          <header className="flex items-center gap-3 pb-5"><img src={logo} alt="نواة" className="h-10 w-24 object-contain" /><div className="min-w-0"><h2 className="break-words font-display text-xl">{staff.full_name}</h2><p className="text-xs text-muted-foreground">خدماتي · معاينة بدون بيانات شخصية</p></div></header>
          {self.some((s) => s.key === "self:report") && <Button variant="ghost" onClick={() => setActive("self:report")} className="mb-4 h-auto w-full justify-between rounded-3xl bg-ink p-5 text-primary-foreground hover:bg-primary hover:text-primary-foreground"><span className="text-start"><span className="block text-base">أيام حضورك هذا الشهر</span><span className="mt-2 block text-3xl">— / —</span></span><PanelsTopLeft className="h-8 w-8" /></Button>}
          <div className="grid gap-2 sm:grid-cols-2">{self.filter((s) => !["self:attendance", "self:report"].includes(s.key)).map((s) => <Button key={s.key} variant="outline" className="h-auto min-h-14 whitespace-normal text-start" onClick={() => setActive(s.key)}>{s.label}</Button>)}</div>
          {self.some((s) => s.key === "self:attendance") && <div className="mt-6 flex flex-col items-center gap-2"><Button variant="default" className="h-20 w-20 rounded-full shadow-glow" aria-label="معاينة البصمة" onClick={() => setActive("self:attendance")}><Fingerprint className="size-10" /></Button><span className="text-xs text-muted-foreground">حضور وانصراف</span></div>}
          {!self.length && <p className="py-8 text-center text-muted-foreground">لا توجد خدمات شخصية متاحة ضمن الاختيارات الحالية.</p>}
        </div> : <div className="grid gap-5 md:grid-cols-[240px_1fr]">
          <nav aria-label="شاشات الموظف" className="space-y-4 border-e pe-4">
            {groups.map((group) => { const items = available.filter((s) => s.group === group); return items.length > 0 && <section key={group}><h3 className="mb-2 text-xs font-semibold text-muted-foreground">{group}</h3>{items.map((s) => <Button key={s.key} variant={active === s.key ? "secondary" : "ghost"} onClick={() => setActive(s.key)} className="mb-1 h-auto min-h-9 w-full justify-start whitespace-normal text-start text-xs">{s.label}</Button>)}</section>; })}
          </nav>
          <div className="py-4"><ShieldCheck className="mb-3 h-9 w-9 text-primary" /><h2 className="text-xl font-semibold">{chosen?.label ?? (model.isHr ? "مساحة الإدارة" : "الخدمات المتاحة للموظف")}</h2><p className="mt-3 text-sm text-muted-foreground">{chosen ? "الشاشة متاحة وفق الدور والاختيارات وباقة الشركة." : "اختر شاشة من القائمة لمراجعة إتاحتها."}</p><p className="mt-2 text-xs text-muted-foreground">لا تُعرض هنا سجلات أو رواتب أو طلبات حقيقية.</p>{!available.length && <p className="mt-4 text-destructive">لا توجد شاشات متاحة.</p>}</div>
        </div>}
        {view === "portal" && chosen && <section aria-live="polite" className="mt-5 border-t pt-4"><h3 className="font-semibold">{chosen.label}</h3><p className="mt-1 text-sm text-muted-foreground">متاح للموظف. العرض توضيحي بدون سجلات شخصية.</p>{chosen.key === "self:attendance" && <p className="mt-1 text-xs text-muted-foreground">قبول البصمة الفعلية يظل خاضعًا لتفعيل الشركة وقاعدة الموقع الخاصة بالموظف.</p>}</section>}
        <div className="mt-6 border-t pt-4"><Button size="sm" variant="ghost" aria-expanded={showHidden} onClick={() => setShowHidden((v) => !v)}><Lock className="h-4 w-4" /> {showHidden ? "إخفاء غير المتاح" : "لماذا الشاشات الأخرى غير متاحة؟"}</Button>{showHidden && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{model.screens.filter((s) => !s.allowed).map((s) => <li key={s.key} className="flex items-start justify-between gap-3 border-b py-2 text-xs"><span>{s.label}</span><span className="text-muted-foreground">{REASONS[s.reason]}</span></li>)}</ul>}</div>
      </div>
      <footer className="flex justify-end border-t px-5 py-3"><Button variant="outline" onClick={onClose}>إنهاء المعاينة</Button></footer>
    </DialogContent>
  </Dialog>;
}