import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, CalendarDays, Clock, Gavel, Layers, RotateCcw, Save, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { ShiftsPanel } from "@/components/hr/settings/ShiftsPanel";
import { SitesPanel } from "@/components/hr/settings/SitesPanel";
import { HolidaysPanel } from "@/components/hr/settings/HolidaysPanel";
import { StatutoryPanel } from "@/components/hr/settings/StatutoryPanel";
import { PayPlansPanel } from "@/components/hr/settings/PayPlansPanel";
import { DevicesPanel } from "@/components/hr/settings/DevicesPanel";
import { HrPermissionsPanel } from "@/components/hr/settings/HrPermissionsPanel";
import { NotificationRulesPanel } from "@/components/hr/settings/NotificationRulesPanel";
import { CompanyScreensPanel } from "@/components/hr/settings/CompanyScreensPanel";
import { AttendanceTab, LeaveTab, NumberField, PenaltiesTab, Section, type TabProps } from "@/components/hr/settings/PolicyTabs";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { useSubscription } from "@/hooks/use-subscription";
import { DEFAULT_POLICY, validatePolicy, type CompanyPolicy } from "@/lib/company-policy";
import { payrollCycle } from "@/lib/payroll-cycle";
import { screenAllowed } from "@/lib/screen-access";
import { ActivityAttendanceSetting, TaskLimitsPanel } from "@/components/hr/settings/TaskLimitsPanel";
import { CompanyOnboardingWizard } from "@/components/hr/settings/CompanyOnboardingWizard";
import { setupCanEdit } from "@/lib/company-setup";

const TABS = ["setup", "attendance", "shifts", "penalties", "leave", "salary", "devices", "access", "tasks", "master", "menus"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (TABS.includes(s["tab"] as Tab) ? { tab: s["tab"] as Tab } : {}),
  head: () => pageHead("إعدادات الشركة | نواة", "مركز واحد لكل إعدادات الشركة: الحضور والتأخير والورديات والجزاءات والإجازات والرواتب والأجهزة والصلاحيات."),
  component: SettingsPage,
});

const fmt = (n: number) => n.toLocaleString("ar-EG", { maximumFractionDigits: 2 });

function SettingsPage() {
  const { data: me } = useMe();
  const { tab = "attendance" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { policy, saved, isLoading } = useCompanyPolicy();
  const subscription = useSubscription();
  const hasPayroll = subscription.has("payroll");
  const hasPlans = subscription.has("pay_plans");
  const allowedTabs = TABS.filter((key) => key === "setup" ? !!me && setupCanEdit(me.roles, me.isMaster) && screenAllowed("/settings", me, me.screens, subscription.has) : key === "master" ? me?.isMaster : key === "menus" ? false : !!me && screenAllowed(`settings:${key}`, me, me.screens, subscription.has));
  const canEdit = !!me?.isHr && !me.isMaster;
  const qc = useQueryClient();
  const [draft, setDraft] = useState<CompanyPolicy>(policy);
  useEffect(() => setDraft(policy), [policy]);
  const set = <K extends keyof CompanyPolicy>(k: K, v: CompanyPolicy[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const errors = validatePolicy(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);

  const save = useMutation({
    mutationFn: async () => {
      if (errors.length) throw new Error(errors[0]);
      if (!me?.tenantId) throw new Error("سجل الدخول");
      const { error } = await supabase.from("payroll_settings").upsert({
        tenant_id: me.tenantId, ...draft, late_tiers: draft.late_tiers as unknown as NonNullable<Json>,
        updated_by: me.user.id, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ إعدادات الشركة"); qc.invalidateQueries({ queryKey: ["payroll_settings"] }); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">جارٍ التحميل…</div>;
  const active: Tab = allowedTabs.includes(tab) ? tab : allowedTabs[0] ?? "attendance";
  const props: TabProps = { draft, set, canEdit, hasPlans };
  const policyTab = active === "attendance" || active === "penalties" || active === "leave";

  if (!allowedTabs.length) return <p className="py-10 text-center text-muted-foreground">لا توجد إعدادات متاحة لحسابك.</p>;
  return (
    <>
      <PageHeader
        title="إعدادات الشركة"
        subtitle={saved ? "كل قواعد شركتك في مكان واحد — أي تعديل يسري على الطلبات والكشوف الجديدة" : "لسه بتستخدم القيم الافتراضية — عدّل واحفظ لتثبيت قواعد شركتك"}
      />
      <Tabs value={active} onValueChange={(v) => navigate({ search: { tab: v as Tab }, replace: true })} dir="rtl">
        <TabsList className="mb-5 h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
          {allowedTabs.includes("setup") && <TabsTrigger value="setup" className="gap-2"><Layers className="h-4 w-4" />تهيئة الشركة</TabsTrigger>}
          {allowedTabs.includes("attendance") && <TabsTrigger value="attendance" className="gap-2"><CalendarClock className="h-4 w-4" /> الحضور والتأخير</TabsTrigger>}
          {allowedTabs.includes("shifts") && <TabsTrigger value="shifts" className="gap-2"><Clock className="h-4 w-4" /> الورديات والمواقع</TabsTrigger>}
          {allowedTabs.includes("penalties") && <TabsTrigger value="penalties" className="gap-2"><Gavel className="h-4 w-4" /> الجزاءات والخصومات</TabsTrigger>}
          {allowedTabs.includes("leave") && <TabsTrigger value="leave" className="gap-2"><CalendarDays className="h-4 w-4" /> الإجازات والعطلات</TabsTrigger>}
          {allowedTabs.includes("salary") && <TabsTrigger value="salary" className="gap-2"><Wallet className="h-4 w-4" /> الرواتب والخطط</TabsTrigger>}
          {allowedTabs.includes("devices") && <TabsTrigger value="devices" className="gap-2"><Smartphone className="h-4 w-4" /> الأجهزة</TabsTrigger>}
          {allowedTabs.includes("access") && <TabsTrigger value="access" className="gap-2"><ShieldCheck className="h-4 w-4" /> الصلاحيات</TabsTrigger>}
          {allowedTabs.includes("tasks") && <TabsTrigger value="tasks" className="gap-2"><Layers className="h-4 w-4" /> حدود المهام</TabsTrigger>}
          {me?.isMaster && <TabsTrigger value="master" className="gap-2"><ShieldCheck className="h-4 w-4" /> شاشات الشركات</TabsTrigger>}
        </TabsList>

        {policyTab && hasPlans && (
          <Card className="mb-4 flex flex-wrap items-center gap-2 border-primary/30 bg-primary/5 p-3 text-sm">
            <Layers className="h-4 w-4 text-primary" />
            دي القواعد العامة للشركة. لو إدارة أو فرع ليهم قواعد مختلفة (أيام راحة، تأخير، جزاءات، إجازات) حطها جوه خطة الأجور بتاعتهم.
            <Link to="/settings" search={{ tab: "salary" }} className="font-medium text-primary hover:underline">خطط الأجور ←</Link>
          </Card>
        )}

        {errors.length > 0 && (
          <Card className="mb-4 border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            {errors.map((e) => <div key={e}>• {e}</div>)}
          </Card>
        )}

        {allowedTabs.includes("setup") && <TabsContent value="setup"><CompanyOnboardingWizard /></TabsContent>}
        <TabsContent value="attendance"><AttendanceTab {...props} policy={policy} dirty={dirty} /></TabsContent>
        <TabsContent value="shifts" className="space-y-8"><ShiftsPanel /><SitesPanel /></TabsContent>
        <TabsContent value="penalties"><PenaltiesTab {...props} /></TabsContent>
        <TabsContent value="leave" className="space-y-8"><LeaveTab {...props} /><HolidaysPanel /></TabsContent>
        {hasPayroll && (
          <TabsContent value="salary" className="space-y-8">
            <SalaryTab {...props} />
            {hasPlans && <PayPlansPanel />}
            <StatutoryPanel />
          </TabsContent>
        )}
        <TabsContent value="devices"><DevicesPanel /></TabsContent>
        <TabsContent value="access" className="space-y-8"><HrPermissionsPanel /><NotificationRulesPanel /></TabsContent>
        {allowedTabs.includes("tasks") && <TabsContent value="tasks"><TaskLimitsPanel /><ActivityAttendanceSetting /></TabsContent>}
        {me?.isMaster && <TabsContent value="master"><CompanyScreensPanel /></TabsContent>}
      </Tabs>

      {canEdit && dirty && (
        <div className="fixed inset-x-0 bottom-16 z-40 flex justify-center px-4 md:bottom-6">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card">
            <span className="text-sm font-medium">عندك تعديلات على قواعد الشركة لسه ما اتحفظتش</span>
            <Button variant="outline" size="sm" onClick={() => setDraft(policy)}><RotateCcw className="h-4 w-4" /> تراجع</Button>
            <Button size="sm" disabled={errors.length > 0 || save.isPending} onClick={() => save.mutate()}>
              <Save className="h-4 w-4" /> {save.isPending ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function SalaryTab({ draft, set, canEdit }: TabProps) {
  const sample = 6000;
  const day = sample / (draft.salary_day_divisor || 30);
  const hour = day / (draft.work_hours_per_day || 8);
  const ym = new Date().toISOString().slice(0, 7);
  const cycle = Number.isFinite(draft.cycle_start_day) && draft.cycle_start_day >= 1 && draft.cycle_start_day <= 28 ? payrollCycle(ym, draft.cycle_start_day) : null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="دورة الرواتب" hint="1 = الشهر الميلادي كامل. 25 = من يوم 25 في الشهر اللي فات لحد 24 في الشهر الحالي">
        <NumberField label="الدورة تبدأ يوم" unit="من كل شهر" value={draft.cycle_start_day} disabled={!canEdit} onChange={(v) => set("cycle_start_day", v)} />
        {cycle && <p className="mt-3 text-sm">مرتب الشهر ده: من <b className="num" dir="ltr">{cycle.from}</b> إلى <b className="num" dir="ltr">{cycle.to}</b></p>}
      </Section>
      <Section title="قيمة اليوم والساعة" hint="بتستخدم في خصم الغياب والجزاءات والتأخير وحساب الإضافي">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label="قيمة اليوم = الراتب ÷" unit="يوم" value={draft.salary_day_divisor} def={DEFAULT_POLICY.salary_day_divisor} disabled={!canEdit} onChange={(v) => set("salary_day_divisor", v)} />
          <NumberField label="ساعات يوم العمل" unit="ساعة" step={0.5} value={draft.work_hours_per_day} def={DEFAULT_POLICY.work_hours_per_day} disabled={!canEdit} onChange={(v) => set("work_hours_per_day", v)} />
        </div>
        <div className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
          مثال: راتب <b className="num">{fmt(sample)}</b> ← اليوم <b className="num">{fmt(day)}</b> — الساعة <b className="num">{fmt(hour)}</b> — الدقيقة <b className="num">{fmt(hour / 60)}</b>
        </div>
      </Section>
      <Section title="مين بيتحسب بالحضور؟" hint="بيتحدد من ملف الموظف وخطة الأجور" className="lg:col-span-2">
        <ul className="space-y-1 text-sm">
          <li>• الموظف «بالحضور»: بيتصرف له الأيام المدفوعة بس (حضور، تأخير، مأمورية، إجازة مدفوعة، الراحة الأسبوعية، العطلات).</li>
          <li>• الموظف «شهري» أو على خطة معفاة من الحضور: بياخد الشهر كامل.</li>
          <li>• صندوق الشهداء وصندوق الطوارئ: لا يُخصمان.</li>
        </ul>
      </Section>
    </div>
  );
}
