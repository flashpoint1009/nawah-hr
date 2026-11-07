import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { useDepartments, useEmployees, useShifts, useSites } from "@/hooks/use-hr-data";
import { createEmployee } from "@/lib/hr-staff.functions";
import { useSubscription } from "@/hooks/use-subscription";
import { EmployeeImport } from "@/components/hr/EmployeeImport";
import { fileCompletion } from "@/lib/hr-workspace";
import { hrEmployeeProfiles } from "@/lib/hr-employees";

export const Route = createFileRoute("/_authenticated/employees")({
  staticData: { sitemap: false },
  head: () => pageHead("دليل الموظفين | نواة", "نواة — دليل الموظفين لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Employees,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function Employees() {
  const { has } = useSubscription();
  const payroll = has("payroll");
  const { data: me } = useMe();
  const { data: profiles } = useEmployees();
  const emps = profiles ? hrEmployeeProfiles(profiles) : undefined;
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [site, setSite] = useState("");
  const [status, setStatus] = useState("");

  const canHire = me?.isHr || me?.roles.includes("factory_clerk" as never);
  const list = (emps ?? []).filter((e) =>
    (!q || e.full_name.includes(q) || e.employee_code.toLowerCase().includes(q.toLowerCase())) &&
    (!dept || e.department_id === dept) &&
    (!site || e.site_id === site) &&
    (!status || (status === "active" ? e.is_active && !e.hr_file_pending : status === "pending" ? e.hr_file_pending : !e.is_active)),
  );
  const deptName = (id: string | null) => depts?.find((d) => d.id === id)?.name ?? "—";

  return (
    <>
      <PageHeader title="دليل الموظفين" pay={payroll} action={canHire && <div className="flex flex-wrap gap-2">{me?.isHr && <EmployeeImport existingCodes={(emps ?? []).map((e) => e.employee_code)} />}<NewHire /></div>} />
      <section aria-label="ملخص ملفات الموظفين" className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "موظفون نشطون", value: (emps ?? []).filter(e => e.is_active && !e.hr_file_pending).length, tone: "bg-tint-teal text-primary", selected: "active" },
          { label: "ملفات معلّقة", value: (emps ?? []).filter(e => e.hr_file_pending).length, tone: "bg-tint-coral text-accent-foreground", selected: "pending" },
          { label: "غير نشطين", value: (emps ?? []).filter(e => !e.is_active && !e.hr_file_pending).length, tone: "bg-tint-ink text-foreground", selected: "inactive" },
          { label: "اكتمال البيانات الأساسية", value: emps?.length ? Math.round(emps.reduce((sum, e) => sum + fileCompletion(e).percent, 0) / emps.length) : 0, tone: "bg-secondary text-success", selected: "" },
        ].map((s, i) => <Button key={s.label} variant="outline" aria-pressed={status === s.selected} onClick={() => setStatus(status === s.selected ? "" : s.selected)} className={`h-auto min-h-24 min-w-0 flex-col items-start gap-2 whitespace-normal rounded-lg p-4 text-start ${s.tone}`}><span className="text-xs">{s.label}</span><span className="num text-2xl font-bold">{emps ? s.value.toLocaleString("ar-EG") + (i === 3 ? "٪" : "") : "—"}</span></Button>)}
      </section>
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <Input placeholder="بحث بالاسم أو الكود" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={sel} value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">كل الأقسام</option>
          {depts?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select className={sel} value={site} onChange={(e) => setSite(e.target.value)}>
          <option value="">كل المواقع</option>
          {sites?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="pending">ملف معلّق</option>
          <option value="inactive">غير نشط</option>
        </select>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{["الكود", "الاسم", "الوظيفة", "القسم", "التعيين", ...(payroll ? ["إجمالي الراتب"] : []), "اكتمال البيانات", "الحالة"].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {list.map((e) => (
              <tr key={e.id} className="hover:bg-muted/50">
                <td className="num px-4 py-3 font-mono text-xs" dir="ltr">{e.employee_code}</td>
                <td className="px-4 py-3 font-medium"><Link to="/employees/$id" params={{ id: e.id }} className="hover:text-primary hover:underline">{e.full_name}</Link></td>
                <td className="px-4 py-3">{e.job_title}</td>
                <td className="px-4 py-3">{deptName(e.department_id)}</td>
                <td className="num px-4 py-3" dir="ltr">{e.hire_date}</td>
                {payroll && <td className="px-4 py-3"><SecretPayField value={Number(e.base_salary) + Number(e.non_taxable_salary)} /></td>}
                <td className="min-w-32 px-4 py-3"><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>البيانات الأساسية</span><span className="num">{fileCompletion(e).percent}٪</span></div><progress aria-label={`اكتمال بيانات ${e.full_name}`} value={fileCompletion(e).completed} max={fileCompletion(e).total} className="hr-file-progress h-1.5 w-full" /></td>
                <td className="px-4 py-3">
                  {e.hr_file_pending ? <span className="rounded bg-gold-soft px-2 py-0.5 text-xs text-accent-foreground">ملف معلّق</span>
                    : e.is_active ? <span className="rounded bg-secondary px-2 py-0.5 text-xs text-success">نشط</span>
                    : <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">غير نشط</span>}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={payroll ? 8 : 7} className="px-4 py-10 text-center text-muted-foreground">لا توجد نتائج.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function NewHire() {
  const { has } = useSubscription();
  const payroll = has("payroll");
  const { data: me } = useMe();
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const { data: shifts } = useShifts();
  const { data: emps } = useEmployees();
  const qc = useQueryClient();
  const create = useServerFn(createEmployee);
  const [open, setOpen] = useState(false);
  const fullAllowed = !!me?.isHr;
  const [mode, setMode] = useState<"factory" | "full">(fullAllowed ? "full" : "factory");
  const [f, setF] = useState<Record<string, string>>({ hire_date: new Date().toISOString().slice(0, 10) });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const factory = !fullAllowed || mode === "factory";

  const m = useMutation({
    mutationFn: () =>
      create({
        data: {
          mode: factory ? "factory" : "full",
          full_name: f["full_name"] ?? "", job_title: f["job_title"] ?? "", hire_date: f["hire_date"] ?? "",
          ...(f["national_id"] ? { national_id: f["national_id"] } : {}),
          ...(f["phone"] ? { phone: f["phone"] } : {}),
          ...(f["department_id"] ? { department_id: f["department_id"] } : {}),
          ...(f["site_id"] ? { site_id: f["site_id"] } : {}),
          ...(f["shift_id"] ? { shift_id: f["shift_id"] } : {}),
          ...(!factory ? {
            email: f["email"] ?? "", password: f["password"] ?? "",
            ...(payroll ? { base_salary: Number(f["base_salary"] || 0), non_taxable_salary: Number(f["non_taxable_salary"] || 0), insurance_wage: Number(f["insurance_wage"] || 0) } : {}), ...(f["manager_id"] ? { manager_id: f["manager_id"] } : {}),
          } : {}),
        },
      }),
    onSuccess: (r) => {
      toast.success(r.pending ? `تم التسجيل (${r.employee_code}) — بريد الدخول ${r.email}` : `تم تعيين الموظف ${r.employee_code} — بريد الدخول ${r.email}`, { duration: 10000 });
      setOpen(false); setF({ hire_date: new Date().toISOString().slice(0, 10) });
      qc.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const field = (k: string, label: string, type = "text", req = false) => (
    <div className="space-y-1.5"><Label>{label}</Label><Input type={type} required={req} value={f[k] ?? ""} onChange={set(k)} dir={type === "email" || type === "password" ? "ltr" : undefined} /></div>
  );
  const select = (k: string, label: string, opts: { id: string; name: string }[] | undefined) => (
    <div className="space-y-1.5"><Label>{label}</Label>
      <select className={sel} value={f[k] ?? ""} onChange={set(k)}><option value="">—</option>{opts?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus className="h-4 w-4" /> تعيين جديد</Button></DialogTrigger>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>تعيين موظف جديد</DialogTitle></DialogHeader>
        {fullAllowed && (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant={mode === "full" ? "default" : "outline"} onClick={() => setMode("full")}>وضع الموارد البشرية الكامل</Button>
            <Button type="button" size="sm" variant={mode === "factory" ? "default" : "outline"} onClick={() => setMode("factory")}>وضع كاتب المصنع (بدون أجور)</Button>
          </div>
        )}
        {factory && <p className="rounded-md bg-gold-soft p-3 text-xs text-accent-foreground">لا تُسجَّل الأجور أو البريد أو كلمة المرور في هذا الوضع. سيُنشأ بريد داخلي تلقائياً، ويصل تنبيه للموارد البشرية لاستكمال الملف.</p>}
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          {field("full_name", "الاسم الكامل", "text", true)}
          {field("job_title", "المسمى الوظيفي", "text", true)}
          {field("hire_date", "تاريخ التعيين", "date", true)}
          {field("national_id", "الرقم القومي")}
          {field("phone", "الهاتف")}
          {select("department_id", "القسم", depts)}
          {select("site_id", "الموقع", sites)}
          {select("shift_id", "الوردية", shifts)}
          {!factory && (
            <>
              {field("email", "بريد الدخول (اختياري — يتولّد تلقائيًا على نطاق الشركة)", "email")}
              {field("password", "كلمة المرور", "password", true)}
              {payroll && <>{field("base_salary", "الراتب الأساسي", "number")}{field("non_taxable_salary", "غير خاضع للضريبة", "number")}{field("insurance_wage", "الأجر التأميني", "number")}</>}
              {select("manager_id", "المدير المباشر", emps?.map((e) => ({ id: e.id, name: e.full_name })))}
            </>
          )}
          <Button type="submit" className="sm:col-span-2" disabled={m.isPending}>حفظ</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
