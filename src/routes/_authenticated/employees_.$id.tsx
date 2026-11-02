import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField, usePayLock } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useDepartments, useEmployees, usePayPlans, useShifts, useSites } from "@/hooks/use-hr-data";
import { calculateSocialInsurance } from "@/lib/egypt-statutory";
import { useSubscription } from "@/hooks/use-subscription";
import { EmployeeDocuments } from "@/components/hr/EmployeeDocuments";
import { PersonnelFile } from "@/components/hr/PersonnelFile";

export const Route = createFileRoute("/_authenticated/employees_/$id")({
  staticData: { sitemap: false },
  head: () => pageHead("ملف الموظف | نواة", "نواة — ملف الموظف لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Dossier,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
type Form = Record<string, string>;

function Dossier() {
  const { has } = useSubscription();
  const payroll = has("payroll");
  const { id } = Route.useParams();
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const { data: shifts } = useShifts();
  const { data: plans } = usePayPlans();
  const { unlocked } = usePayLock();
  const qc = useQueryClient();
  const e = emps?.find((x) => x.id === id);
  const [f, setF] = useState<Form>({});

  useEffect(() => {
    if (!e) return;
    const o: Form = {};
    for (const [k, v] of Object.entries(e)) o[k] = v == null ? "" : String(v);
    setF(o);
  }, [e]);

  const canEdit = !!me?.isHr;
  const save = useMutation({
    mutationFn: async (extra: Record<string, unknown> = {}) => {
      const num = (k: string) => Number(f[k] || 0);
      const nul = (k: string) => f[k] || null;
      const patch: Record<string, unknown> = {
        full_name: f["full_name"], job_title: f["job_title"], hire_date: f["hire_date"],
        national_id: nul("national_id"), phone: nul("phone"), personal_email: nul("personal_email"),
        military_status: nul("military_status"), social_status: nul("social_status"), religion: nul("religion"), education: nul("education"),
        department_id: nul("department_id"), site_id: nul("site_id"), shift_id: nul("shift_id"), manager_id: nul("manager_id"),
        ...(payroll ? { pay_plan_id: nul("pay_plan_id"), pay_basis: f["pay_basis"] || "attendance", insurance_number: nul("insurance_number"), bank_account: nul("bank_account") } : {}),
        ...extra,
      };
      if (unlocked && payroll) Object.assign(patch, { base_salary: num("base_salary"), non_taxable_salary: num("non_taxable_salary"), insurance_wage: num("insurance_wage") });
      const { error } = await supabase.from("profiles").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الحفظ"); qc.invalidateQueries({ queryKey: ["employees"] }); },
    onError: (err) => toast.error(err.message),
  });

  if (!e) return <p className="text-muted-foreground">جارٍ التحميل…</p>;

  const set = (k: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: ev.target.value });
  const input = (k: string, label: string, type = "text") => (
    <div className="space-y-1.5"><Label>{label}</Label><Input type={type} disabled={!canEdit} value={f[k] ?? ""} onChange={set(k)} /></div>
  );
  const pick = (k: string, label: string, opts: { id: string; name: string }[] | undefined) => (
    <div className="space-y-1.5"><Label>{label}</Label>
      <select className={sel} disabled={!canEdit} value={f[k] ?? ""} onChange={set(k)}><option value="">—</option>{opts?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
    </div>
  );
  const money = (k: string, label: string) => (
    <div className="space-y-1.5"><Label>{label}</Label>
      {unlocked && canEdit ? <Input type="number" step="any" value={f[k] ?? ""} onChange={set(k)} /> : <div className="flex h-9 items-center rounded-md border px-3"><SecretPayField value={f[k]} /></div>}
    </div>
  );
  const ins = calculateSocialInsurance(Number(f["insurance_wage"] || 0));
  const completeReady = Number(f["base_salary"] || 0) > 0 && Number(f["insurance_wage"] || 0) > 0 && !!f["manager_id"];

  return (
    <>
      <PageHeader
        title={e.full_name}
        subtitle={`${e.employee_code} · ${e.job_title}`}
        pay={payroll}
        action={<Link to="/employees" className="text-sm text-muted-foreground hover:text-foreground">← الدليل</Link>}
      />
      {e.hr_file_pending && canEdit && payroll && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 border-gold bg-gold-soft p-4">
          <div className="text-sm">
            <b>ملف معلّق من كاتب المصنع.</b> أكمل الأجر الأساسي والأجر التأميني وحدد المدير المباشر، ثم فعّل الموظف.
            {!unlocked && " (أظهر الرواتب أولاً لإدخال الأجور)"}
          </div>
          <Button disabled={!completeReady || save.isPending} onClick={() => save.mutate({ hr_file_pending: false, is_active: true })}>
            <CheckCircle2 className="h-4 w-4" /> استكمال وتفعيل
          </Button>
        </Card>
      )}
      <Tabs defaultValue="personal" dir="rtl">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="personal">البيانات الشخصية</TabsTrigger>
          <TabsTrigger value="job">{payroll ? "الوظيفة والأجر" : "الوظيفة"}</TabsTrigger>
          {payroll && <TabsTrigger value="insurance">التأمينات</TabsTrigger>}
          <TabsTrigger value="shifts">الورديات</TabsTrigger>
          <TabsTrigger value="file">العقد والمسوغات والعُهد</TabsTrigger>
          <TabsTrigger value="docs">المستندات</TabsTrigger>
        </TabsList>
        <Card className="mt-4 p-5">
          <TabsContent value="personal" className="grid gap-4 sm:grid-cols-3">
            {input("full_name", "الاسم الكامل")}
            {input("national_id", "الرقم القومي")}
            {input("phone", "الهاتف")}
            {input("personal_email", "البريد الشخصي", "email")}
            {input("military_status", "الموقف من التجنيد")}
            {input("social_status", "الحالة الاجتماعية")}
            {input("religion", "الديانة")}
            {input("education", "المؤهل")}
          </TabsContent>
          <TabsContent value="job" className="grid gap-4 sm:grid-cols-3">
            {input("job_title", "المسمى الوظيفي")}
            {input("hire_date", "تاريخ التعيين", "date")}
            {pick("department_id", "القسم", depts)}
            {pick("site_id", "الموقع", sites)}
            {pick("manager_id", "المدير المباشر", emps?.filter((x) => x.id !== id).map((x) => ({ id: x.id, name: x.full_name })))}
            {payroll && <>{pick("pay_plan_id", "خطة الأجر", plans?.map((p) => ({ id: p.id, name: `${p.plan_no} — ${p.name}` })))}
            <div className="space-y-1.5"><Label>أساس الصرف</Label>
              <select className={sel} disabled={!canEdit} value={f["pay_basis"] ?? "attendance"} onChange={set("pay_basis")}>
                <option value="attendance">حسب الحضور</option><option value="monthly">شهري</option><option value="hourly">بالساعة</option>
              </select>
            </div>
            {money("base_salary", "الراتب الأساسي")}
            {money("non_taxable_salary", "غير خاضع للضريبة")}
            <div className="space-y-1.5"><Label>الإجمالي</Label><div className="flex h-9 items-center rounded-md border bg-muted px-3"><SecretPayField value={Number(f["base_salary"] || 0) + Number(f["non_taxable_salary"] || 0)} /></div></div></>}
          </TabsContent>
          {payroll && <TabsContent value="insurance" className="grid gap-4 sm:grid-cols-3">
            {input("insurance_number", "الرقم التأميني")}
            {input("bank_account", "رقم الحساب البنكي (فارغ = صرف نقدي)")}
            {money("insurance_wage", "الأجر التأميني")}
            <div className="space-y-1.5"><Label>الأجر بعد الحدود (2,700 – 16,700)</Label><div className="flex h-9 items-center rounded-md border bg-muted px-3"><SecretPayField value={ins.boundedWage} /></div></div>
            <div className="space-y-1.5"><Label>حصة الموظف 11%</Label><div className="flex h-9 items-center rounded-md border bg-muted px-3"><SecretPayField value={ins.employeeShare} /></div></div>
            <div className="space-y-1.5"><Label>حصة الشركة 18.75%</Label><div className="flex h-9 items-center rounded-md border bg-muted px-3"><SecretPayField value={ins.employerShare} /></div></div>
          </TabsContent>}
          <TabsContent value="shifts" className="grid gap-4 sm:grid-cols-3">
            {pick("shift_id", "الوردية", shifts)}
            {(() => {
              const s = shifts?.find((x) => x.id === f["shift_id"]);
              return s ? (
                <div className="text-sm text-muted-foreground sm:col-span-2">
                  <span dir="ltr">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</span> · سماح {s.grace_minutes} دقيقة
                  {s.ramadan_start_time && <> · رمضان <span dir="ltr">{s.ramadan_start_time.slice(0, 5)} – {s.ramadan_end_time?.slice(0, 5)}</span></>}
                </div>
              ) : null;
            })()}
          </TabsContent>
          <TabsContent value="file">
            {e && <PersonnelFile userId={e.id} tenantId={e.tenant_id} hireDate={e.hire_date} canEdit={canEdit} {...(me?.user.id ? { actorId: me.user.id } : {})} />}
          </TabsContent>
          <TabsContent value="docs">
            {e && <EmployeeDocuments userId={e.id} tenantId={e.tenant_id} canEdit={canEdit} {...(me?.user.id ? { uploaderId: me.user.id } : {})} />}
          </TabsContent>
          {canEdit && <Button className="mt-5" onClick={() => save.mutate({})} disabled={save.isPending}>حفظ التغييرات</Button>}
        </Card>
      </Tabs>
    </>
  );
}
