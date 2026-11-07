import { useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Check, Copy, Download, Grid3x3, Upload, UserCog, Users } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { buildCompany, listCompaniesAndDemos } from "@/lib/saas.functions";
import { masterImportEmployees } from "@/lib/hr-staff.functions";
import { buildCompanySchema } from "@/lib/saas-rules";
import { ALL_MODULES, MODULE_LABELS, type ModuleKey } from "@/lib/subscription-rules";
import { SCREEN_CHOICES as ALL_SCREENS, MASTER_ONLY_SCREENS } from "@/lib/screen-access";
const SCREEN_CHOICES = ALL_SCREENS.filter((c) => !(MASTER_ONLY_SCREENS as readonly string[]).includes(c.key));
import { toggleCeiling } from "@/lib/company-screens";
import { EMPLOYEE_IMPORT_HEADERS, reviewEmployeeRows, type ReviewedEmployeeRow } from "@/lib/employee-import";
import { companyEmailDomain } from "@/lib/login-email";

const STEPS = [
  { title: "بيانات الشركة", icon: Building2 },
  { title: "المسؤول", icon: UserCog },
  { title: "الباقة والشاشات", icon: Grid3x3 },
  { title: "رفع الموظفين", icon: Users },
] as const;

type Form = Record<"company_name" | "email_domain" | "commercial_register" | "tax_id" | "address" | "phone" | "activity" | "full_name" | "email" | "password", string>;
const EMPTY: Form = { company_name: "", email_domain: "", commercial_register: "", tax_id: "", address: "", phone: "", activity: "", full_name: "", email: "", password: "" };

/** Platform owner wizard: company details → administrator → plan & screens → optional Excel employees → handover. */
export function BuildCompanyWizard() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const meta = useQuery({ queryKey: ["companies-demos"], queryFn: () => listCompaniesAndDemos(), enabled: me?.isMaster === true });
  const build = useServerFn(buildCompany);
  const importRows = useServerFn(masterImportEmployees);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [role, setRole] = useState<"company_admin" | "hr_manager">("company_admin");
  const [planId, setPlanId] = useState("");
  const [modules, setModules] = useState<ModuleKey[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [rows, setRows] = useState<ReviewedEmployeeRow[]>([]);
  const [results, setResults] = useState<{ code: string; ok: boolean; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ tenant_id: string; email: string; domain: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const plan = meta.data?.plans.find((p) => p.id === planId);
  const automaticDomain = useMemo(() => companyEmailDomain(form.company_name, (meta.data?.companies ?? []).flatMap((c) => c.email_domain ? [c.email_domain] : [])), [form.company_name, meta.data?.companies]);
  const effectiveDomain = form.email_domain || automaticDomain;
  const validRows = rows.filter((r) => r.employee);
  const groups = useMemo(() => [...new Set(SCREEN_CHOICES.map((c) => c.group))], []);

  if (!me?.isMaster) return <p className="text-muted-foreground">متاح لمالك المنصة فقط.</p>;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function stepError(): string {
    const payload = { ...form, role, plan_id: planId || "00000000-0000-0000-0000-000000000000", modules, blocked };
    const parsed = buildCompanySchema.safeParse(payload);
    const bad = new Set(parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0])));
    if (step === 0 && bad.has("company_name")) return "اكتب اسم الشركة (حرفين على الأقل)";
    if (step === 0 && bad.has("email_domain")) return "نطاق الإيميل غير صالح (مثال: company.com)";
    if (step === 1 && bad.has("full_name")) return "اكتب اسم المسؤول";
    if (step === 1 && bad.has("email")) return "إيميل المسؤول غير صالح";
    if (step === 1 && bad.has("password")) return "كلمة المرور ١٢ حرفًا على الأقل وفيها حرف كبير وصغير ورقم";
    if (step === 2 && !planId) return "اختر الباقة (عدد الموظفين)";
    if (step === 3 && plan && validRows.length > plan.max_employees - 1) return `الملف فيه ${validRows.length} موظف والباقة تسمح بـ ${plan.max_employees} شامل المسؤول`;
    return "";
  }
  function next() { const e = stepError(); if (e) { toast.error(e); return; } setStep((s) => s + 1); }

  async function readFile(f?: File) {
    setRows([]); if (!f) return;
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const sheet = book.Sheets[book.SheetNames[0] ?? ""];
      if (!sheet) throw new Error();
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!data.length || data.length > 500) throw new Error();
      setRows(reviewEmployeeRows(data, new Set()));
    } catch { toast.error("تعذّر قراءة الملف؛ راجع الأعمدة (حتى ٥٠٠ موظف)"); }
    finally { if (file.current) file.current.value = ""; }
  }
  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[...EMPLOYEE_IMPORT_HEADERS], ["001", "اسم الموظف", "محاسب", "2024-01-01", "01000000000", "", "", "", "", "", "5000", "0", "5000", "", ""]]), "الموظفون");
    XLSX.writeFile(book, "nawah-employees-template.xlsx");
  }

  async function finish() {
    const e = stepError(); if (e) { toast.error(e); return; }
    setBusy(true);
    try {
      const made = await build({ data: { ...form, role, plan_id: planId, modules, blocked } });
      const employees = validRows.flatMap((r) => (r.employee ? [r.employee] : []));
      const out: typeof results = [];
      for (let i = 0; i < employees.length; i += 20) {
        out.push(...await importRows({ data: { tenant_id: made.tenant_id, rows: employees.slice(i, i + 20) } }));
        setResults([...out]);
      }
      setDone({ tenant_id: made.tenant_id, email: made.email, domain: made.domain });
      qc.invalidateQueries({ queryKey: ["companies-demos"] });
      qc.invalidateQueries({ queryKey: ["master-companies"] });
    } catch (err) { toast.error(err instanceof Error ? err.message : "تعذّر بناء الشركة"); }
    finally { setBusy(false); }
  }

  if (done) {
    const login = `${typeof window !== "undefined" ? window.location.origin : ""}/auth`;
    const handover = `شركة: ${form.company_name}\nنطاق حسابات الدخول: ${done.domain}\nرابط الدخول: ${login}\nالإيميل: ${done.email}\nكلمة المرور المؤقتة: ${form.password}\nبرجاء تغيير كلمة المرور بعد أول دخول.`;
    const ok = results.filter((r) => r.ok).length;
    return <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="الشركة جاهزة للتسليم" subtitle={form.company_name} />
      <Card className="space-y-3 p-6">
        <p className="flex items-center gap-2 font-semibold text-success"><Check className="h-5 w-5" /> تم إنشاء الشركة والمسؤول{results.length ? ` و${ok} موظف من ${results.length}` : ""}</p>
        <pre dir="rtl" className="whitespace-pre-wrap rounded-lg bg-muted p-4 text-sm">{handover}</pre>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { navigator.clipboard.writeText(handover); toast.success("تم نسخ بيانات التسليم"); }}><Copy className="h-4 w-4" /> نسخ بيانات التسليم</Button>
          <Button variant="outline" asChild><Link to="/companies">رجوع للشركات</Link></Button>
        </div>
        {results.some((r) => !r.ok) && <div className="text-sm text-destructive">{results.filter((r) => !r.ok).map((r) => <div key={r.code}>• {r.code}: {r.message}</div>)}</div>}
      </Card>
    </div>;
  }

  return <div className="mx-auto max-w-3xl space-y-4">
    <PageHeader title="بناء شركة جديدة" subtitle="جهّز الشركة للعميل وسلّمها لمسؤولها" />
    <ol className="grid grid-cols-4 gap-2">{STEPS.map((s, i) => <li key={s.title} className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center text-xs ${i === step ? "border-primary bg-primary/10 text-primary" : i < step ? "text-success" : "text-muted-foreground"}`}><s.icon className="h-4 w-4" />{s.title}</li>)}</ol>
    <Card className="space-y-4 p-6">
      {step === 0 && <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c-name" label="اسم الشركة *" value={form.company_name} onChange={set("company_name")} />
        <Field id="c-activity" label="النشاط" value={form.activity} onChange={set("activity")} />
        <div className="space-y-2"><Field id="c-domain" label="نطاق إيميلات الدخول (اختياري)" value={form.email_domain} onChange={set("email_domain")} ltr placeholder={automaticDomain} /><p className="-mt-2 text-xs text-muted-foreground">سيتولّد تلقائيًا: <span dir="ltr" className="font-mono">{automaticDomain}</span></p></div>
        <Field id="c-phone" label="التليفون" value={form.phone} onChange={set("phone")} ltr />
        <Field id="c-cr" label="السجل التجاري" value={form.commercial_register} onChange={set("commercial_register")} />
        <Field id="c-tax" label="البطاقة الضريبية" value={form.tax_id} onChange={set("tax_id")} />
        <div className="sm:col-span-2"><Field id="c-address" label="العنوان" value={form.address} onChange={set("address")} /></div>
      </div>}
      {step === 1 && <div className="grid gap-4 sm:grid-cols-2">
        <Field id="a-name" label="اسم المسؤول *" value={form.full_name} onChange={set("full_name")} />
        <div className="space-y-2"><Field id="a-email" label="إيميل الدخول (اختياري)" value={form.email} onChange={set("email")} ltr placeholder={`admin@${effectiveDomain}`} /><p className="-mt-2 text-xs text-muted-foreground">اتركه فارغًا ليتولّد تلقائيًا على نطاق الشركة.</p></div>
        <Field id="a-pass" label="كلمة مرور مؤقتة *" value={form.password} onChange={set("password")} ltr />
        <div className="space-y-2"><Label>دوره</Label><Select value={role} onValueChange={(v) => setRole(v as typeof role)}><SelectTrigger aria-label="دور المسؤول"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="company_admin">مدير الشركة</SelectItem><SelectItem value="hr_manager">مدير الموارد البشرية</SelectItem></SelectContent></Select></div>
        <p className="text-xs text-muted-foreground sm:col-span-2">المسؤول هو اللي هيحدد سياسات الشركة (التأخير، الإجازات، الرواتب) ويوزّع الشاشات على موظفيه.</p>
      </div>}
      {step === 2 && <div className="space-y-5">
        <div className="space-y-2"><Label>الباقة (الحد الأقصى للموظفين) *</Label><Select value={planId} onValueChange={setPlanId}><SelectTrigger aria-label="الباقة"><SelectValue placeholder="اختر الباقة" /></SelectTrigger><SelectContent>{(meta.data?.plans ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — حتى {p.max_employees.toLocaleString("ar-EG")} موظف</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>موديولات إضافية</Label><div className="flex flex-wrap gap-3">{ALL_MODULES.map((m) => <label key={m} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"><Switch checked={modules.includes(m)} onCheckedChange={(on) => setModules((x) => on ? [...x, m] : x.filter((y) => y !== m))} />{MODULE_LABELS[m]}</label>)}</div></div>
        <div className="space-y-3"><Label>الشاشات المتاحة للشركة ({SCREEN_CHOICES.length - blocked.length} من {SCREEN_CHOICES.length})</Label>
          {groups.map((g) => <div key={g}><p className="mb-1 text-xs font-semibold text-muted-foreground">{g}</p><div className="grid gap-1 sm:grid-cols-2">{SCREEN_CHOICES.filter((c) => c.group === g).map((c) => <label key={c.key} className={`flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm ${c.parent ? "ms-4" : ""}`}><span>{c.label}</span><Switch checked={!blocked.includes(c.key)} onCheckedChange={(on) => setBlocked((b) => toggleCeiling(b, c.key, on))} aria-label={c.label} /></label>)}</div></div>)}
        </div>
      </div>}
      {step === 3 && <div className="space-y-3">
        <p className="text-sm text-muted-foreground">اختياري — ارفع ملف Excel بالموظفين ({EMPLOYEE_IMPORT_HEADERS.slice(0, 4).join("، ")}…). القسم والفرع والوردية سيبهم فاضيين؛ المسؤول هيعرّفهم بعدين.{plan ? ` الباقة تسمح بـ ${plan.max_employees} موظف شامل المسؤول.` : ""}</p>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={template}><Download className="h-4 w-4" /> تنزيل النموذج</Button><Button variant="outline" onClick={() => file.current?.click()}><Upload className="h-4 w-4" /> اختيار ملف</Button><input ref={file} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="ملف الموظفين" onChange={(e) => readFile(e.target.files?.[0])} /></div>
        {rows.length > 0 && <div className="max-h-64 overflow-y-auto rounded-lg border text-sm"><p className="sticky top-0 bg-muted px-3 py-2 font-medium">{validRows.length} صالح · {rows.length - validRows.length} فيه أخطاء</p>{rows.map((r) => <div key={r.row} className={`flex justify-between gap-2 border-t px-3 py-1.5 ${r.error ? "text-destructive" : ""}`}><span>{r.code} — {r.name}</span><span>{r.error ?? "جاهز"}</span></div>)}</div>}
        {busy && results.length > 0 && <p className="text-sm">جارٍ رفع الموظفين: {results.length} / {validRows.length}</p>}
      </div>}
      <div className="flex justify-between gap-2 border-t pt-4">
        <Button variant="ghost" disabled={busy || step === 0} onClick={() => setStep((s) => s - 1)}>السابق</Button>
        {step < 3 ? <Button onClick={next}>التالي</Button> : <Button disabled={busy} onClick={finish}>{busy ? "جارٍ البناء…" : "بناء الشركة وتسليمها"}</Button>}
      </div>
    </Card>
  </div>;
}

function Field({ id, label, value, onChange, ltr, placeholder }: { id: string; label: string; value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; ltr?: boolean; placeholder?: string }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} value={value} onChange={onChange} dir={ltr ? "ltr" : undefined} placeholder={placeholder} autoComplete="off" /></div>;
}
