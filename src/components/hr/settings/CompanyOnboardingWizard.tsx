import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Download, MapPin, Plus, Save, Trash2, Upload, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompanySetup } from "@/hooks/use-company-setup";
import { useSubscription } from "@/hooks/use-subscription";
import { saveCompanySetup } from "@/lib/company-setup.functions";
import { blankSetup, companySetupSchema, completionErrors, newSetupSite, reviewSetupWorkbook, starterSetup, type CompanySetup, type SetupSite } from "@/lib/company-setup";
import { EMPLOYEE_IMPORT_HEADERS, type EmployeeImportRow } from "@/lib/employee-import";
import { importEmployees } from "@/lib/hr-staff.functions";
import { METHOD_LABELS, needsGps, needsSelfie, type AttendanceMethod } from "@/lib/mobile-attendance";
import { AttendanceTab, LeaveTab, PenaltiesTab, selectCls } from "./PolicyTabs";
import { payrollCycle } from "@/lib/payroll-cycle";
import { useEmployees } from "@/hooks/use-hr-data";

const STEPS = ["بيانات الشركة", "القواعد العامة والوردية", "المواقع", "قواعد الرواتب", "المراجعة والتسكين"];
export function CompanyOnboardingWizard() {
  const setup = useCompanySetup();
  const subscription = useSubscription();
  const employeesQuery = useEmployees();
  const qc = useQueryClient();
  const save = useServerFn(saveCompanySetup);
  const sendEmployees = useServerFn(importEmployees);
  const [draft, setDraft] = useState<CompanySetup | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [employees, setEmployees] = useState<EmployeeImportRow[]>([]);
  const [preview, setPreview] = useState<ReturnType<typeof reviewSetupWorkbook> | null>(null);
  const [results, setResults] = useState<{ code: string; ok: boolean; message: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (setup.data && !draft) { setDraft(setup.data.draft); setEmployees(setup.data.draft.employees); setRevision(setup.data.revision); } }, [setup.data, draft]);
  if (setup.isError) return <p role="alert" className="text-destructive">{setup.error.message}</p>;
  if (!draft || !setup.data) return <p className="text-muted-foreground">جارٍ تحميل بيانات الشركة…</p>;
  const d = draft;
  const set = <K extends keyof CompanySetup>(key: K, value: CompanySetup[K]) => setDraft(prev => prev ? { ...prev, [key]: value } : prev);
  const setPolicy = <K extends keyof CompanySetup["policy"]>(key: K, value: CompanySetup["policy"][K]) => set("policy", { ...d.policy, [key]: value });
  const updateSite = (i: number, patch: Partial<SetupSite>) => set("sites", d.sites.map((s, j) => j === i ? { ...s, ...patch } : s));
  const canMethod = (method: AttendanceMethod) => method === "disabled" || subscription.has("attendance") && (!needsGps(method) || setup.data?.capabilities.gps) && (!needsSelfie(method) || setup.data?.capabilities.selfie);
  async function persist(action: "draft" | "skipped" | "completed") {
    setBusy(true); setError("");
    try {
      const synced = { ...d, sites: d.sites.map((s, i) => ({ ...s, code: s.code.trim() || `S${i + 1}`, rules: s.special ? s.rules : structuredClone(d.policy) })) };
      setDraft(synced);
      const parsed = companySetupSchema.safeParse(synced);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "راجع البيانات");
      if (action === "completed" && completionErrors(synced).length) throw new Error(completionErrors(synced)[0]);
      const result = await save({ data: { draft: { ...synced, employees }, revision, action } });
      setRevision(result.revision);
      if (action === "completed" && employees.length) {
        const completed: typeof results = [];
        for (let i = 0; i < employees.length; i += 20) { completed.push(...await sendEmployees({ data: { rows: employees.slice(i, i + 20) } })); setResults([...completed]); }
        const failed = new Set(completed.filter(r => !r.ok).map(r => r.code));
        const pending = employees.filter(e => failed.has(e.code));
        setEmployees(pending);
        const cleared = await save({ data: { draft: { ...synced, employees: pending }, revision: result.revision, action: "imported" } });
        setRevision(cleared.revision);
      }
      await qc.invalidateQueries();
      const refreshed = await setup.refetch();
      if (refreshed.data) { setDraft(refreshed.data.draft); setEmployees(refreshed.data.draft.employees); setRevision(refreshed.data.revision); }
      toast.success(action === "completed" ? "تم اعتماد إعدادات الشركة" : action === "skipped" ? "تم التأجيل؛ يمكنك العودة من الإعدادات" : "تم حفظ المسودة");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر الحفظ؛ راجع النتائج قبل إعادة المحاولة"); }
    finally { setBusy(false); }
  }
  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    const add = (name: string, rows: unknown[][]) => XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
    add("الشركة", [["الحقل", "القيمة"], ...Object.entries(d.company)]);
    add("السياسة", [["الحقل", "القيمة"], ...Object.entries(d.policy).map(([k, v]) => [k, JSON.stringify(v)])]);
    add("المواقع", [["الاسم", "الكود", "العنوان", "خط العرض", "خط الطول", "النطاق", "قواعد خاصة", "طريقة البصمة", "بدل الموقع", "القواعد"], ...d.sites.map(s => [s.name, s.code, s.address, s.latitude, s.longitude, s.radius_meters, s.special ? "نعم" : "لا", s.method ?? "", s.allowance, JSON.stringify(s.rules)])]);
    add("الوردية", [["الاسم", "البداية", "النهاية", "السماح"], [d.shift.name, d.shift.start_time, d.shift.end_time, d.shift.grace_minutes]]);
    add("الموظفون", [[...EMPLOYEE_IMPORT_HEADERS]]);
    XLSX.writeFile(book, "nawah-company-setup.xlsx");
  }
  async function read(file?: File) {
    if (!file) return;
    setError(""); setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("الملف أكبر من 5 ميجابايت");
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheets: Record<string, Record<string, unknown>[]> = {};
      for (const name of book.SheetNames) { const sheet = book.Sheets[name]; if (sheet) sheets[name] = XLSX.utils.sheet_to_json(sheet, { defval: "" }); }
      if (!Object.keys(sheets).some(n => ["الشركة", "السياسة", "المواقع", "الوردية", "الموظفون"].includes(n))) {
        const first = book.SheetNames[0]; sheets["الموظفون"] = first ? sheets[first] ?? [] : [];
      }
      if ((sheets["الموظفون"]?.length ?? 0) > 500) throw new Error("الحد الأقصى 500 موظف لكل ملف");
      const p = reviewSetupWorkbook(sheets, d);
      const existing = new Set(employeesQuery.data?.map(e => e.employee_code.toLowerCase()) ?? []);
      for (const e of p.employees) if (existing.has(e.code.toLowerCase())) p.errors.push(`${e.code}: مسجل بالفعل في الشركة`);
      setPreview(p);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر قراءة الملف"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  const tabsProps = { draft: d.policy, set: setPolicy, canEdit: !busy, hasPlans: subscription.has("pay_plans"), scope: "plan" as const };
  const cycle = Number.isInteger(d.policy.cycle_start_day) && d.policy.cycle_start_day >= 1 && d.policy.cycle_start_day <= 28 ? payrollCycle(new Date().toISOString().slice(0, 7), d.policy.cycle_start_day) : null;
  return <section dir="rtl" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5"><div className="flex items-center gap-3"><Building2 className="h-8 w-8 text-primary" /><div><h2 className="text-xl font-bold">تجهيز {d.company.name}</h2><p className="text-sm text-muted-foreground">{setup.data.status === "completed" ? "الإعدادات معتمدة" : "مسودة إعدادات الشركة"}</p></div></div><Button variant="ghost" disabled={busy} onClick={() => persist("skipped")}>تخطي الآن</Button></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={template}><Download className="h-4 w-4" />نموذج السياسة والموظفين</Button><Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Upload className="h-4 w-4" />رفع Excel / CSV</Button><input ref={input} type="file" accept=".xlsx,.xls,.csv" aria-label="ملف تهيئة الشركة" className="hidden" onChange={e => read(e.target.files?.[0])} /><Button variant="outline" disabled={busy} onClick={() => { if (window.confirm("استبدال اختيارات المسودة بالقواعد الجاهزة؟ لن تُحذف البيانات المحفوظة.")) setDraft({ ...starterSetup(d.company.name), company: d.company }); }}><Wand2 className="h-4 w-4" />القواعد الجاهزة</Button><Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm("مسح اختيارات المسودة فقط؟ البيانات السابقة والحسابات القانونية لن تُحذف.")) setDraft(blankSetup(d)); }}><Trash2 className="h-4 w-4" />ابدأ من الصفر</Button></div>
    {preview && <div className="space-y-3 border-s-4 border-primary bg-muted p-4"><h3 className="font-semibold">مراجعة الملف: {preview.draft.sites.length} مواقع · {preview.employees.length} موظفين</h3>{preview.errors.map((e, i) => <p key={i} className="text-sm text-destructive">{e}</p>)}<div className="flex gap-2"><Button disabled={busy || !!preview.errors.length} onClick={() => { setDraft(preview.draft); setEmployees(preview.employees); setPreview(null); }}><Check className="h-4 w-4" />تسكين في المسودة</Button><Button variant="ghost" onClick={() => setPreview(null)}>إلغاء</Button></div></div>}
    <ol className="flex flex-wrap gap-2 border-b pb-4">{STEPS.map((label, i) => <li key={label}><Button size="sm" disabled={busy} variant={d.step === i ? "default" : "ghost"} onClick={() => set("step", i)}>{i + 1}. {label}</Button></li>)}</ol>
    {d.step === 0 && <div className="space-y-6"><div className="grid gap-4 sm:grid-cols-2">{Object.entries({ name: "اسم الشركة", activity: "النشاط", tax_id: "رقم التسجيل الضريبي — اختياري", commercial_register: "السجل التجاري — اختياري", address: "عنوان الشركة", phone: "هاتف الشركة", contact_name: "اسم المسؤول", contact_email: "بريد المسؤول" }).map(([key, label]) => <Field key={key} label={label} value={d.company[key as keyof typeof d.company]} disabled={busy} onChange={value => set("company", { ...d.company, [key]: value })} />)}</div>{d.responsible && <div className="space-y-4 border-t pt-5"><h3 className="font-semibold">وظيفتي في الشركة</h3><label className="block space-y-2 text-sm"><span>الوظيفة</span><select aria-label="وظيفتي في الشركة" className={selectCls} disabled={busy} value={d.responsible.job_title} onChange={e => { if (d.responsible) set("responsible", { ...d.responsible, job_title: e.target.value }); }}><option value="">اختر الوظيفة</option>{[...new Set(["مدير الشركة", "مدير الموارد البشرية", d.responsible.job_title].filter(Boolean))].map(title => <option key={title} value={title}>{title}</option>)}</select></label><label className="flex items-center gap-2 text-sm"><Checkbox aria-label="تسجيل نفسي كموظف" checked={d.responsible.employed} disabled={busy} onCheckedChange={v => { if (d.responsible) set("responsible", { ...d.responsible, employed: v === true }); }} />تسجيل نفسي كموظف ضمن الشركة</label>{d.responsible.employed && subscription.has("payroll") && <div className="grid gap-4 sm:grid-cols-2"><Field label="راتبي الأساسي (جنيه)" type="number" value={String(d.responsible.base_salary)} disabled={busy} onChange={v => { if (d.responsible) set("responsible", { ...d.responsible, base_salary: Number(v) }); }} /><Field label="راتبي غير الخاضع للضريبة (جنيه)" type="number" value={String(d.responsible.non_taxable_salary)} disabled={busy} onChange={v => { if (d.responsible) set("responsible", { ...d.responsible, non_taxable_salary: Number(v) }); }} /></div>}</div>}</div>}
    {d.step === 1 && <div className="space-y-6"><div className="space-y-4 border-b pb-5"><label className="flex items-center gap-2"><Checkbox checked={d.shift.enabled} disabled={busy} onCheckedChange={v => set("shift", { ...d.shift, enabled: v === true })} />وردية أساسية</label>{d.shift.enabled && <div className="grid gap-4 sm:grid-cols-4"><Field label="اسم الوردية" value={d.shift.name} onChange={name => set("shift", { ...d.shift, name })} /><Field label="البداية" type="time" value={d.shift.start_time} onChange={start_time => set("shift", { ...d.shift, start_time })} /><Field label="النهاية" type="time" value={d.shift.end_time} onChange={end_time => set("shift", { ...d.shift, end_time })} /><Field label="السماح بالدقائق" type="number" value={String(d.shift.grace_minutes)} onChange={v => set("shift", { ...d.shift, grace_minutes: Number(v) })} /></div>}</div><label className="block space-y-2 text-sm"><span>طريقة الحضور العامة</span><select className={selectCls} value={d.method} onChange={e => set("method", e.target.value as AttendanceMethod)}>{Object.entries(METHOD_LABELS).map(([k, label]) => <option key={k} value={k} disabled={!canMethod(k as AttendanceMethod)}>{label}</option>)}</select></label><AttendanceTab {...tabsProps} /><LeaveTab {...tabsProps} /><PenaltiesTab {...tabsProps} /></div>}
    {d.step === 2 && <div className="space-y-6">{d.sites.map((s, i) => <div key={s.id ?? i} className="space-y-4 border-b pb-6"><div className="flex flex-wrap items-center gap-3"><MapPin className="h-5 w-5 text-primary" /><h3 className="font-semibold">{s.name || `موقع ${i + 1}`}</h3><label className="flex items-center gap-2 text-sm"><Checkbox checked={s.special} disabled={busy || !subscription.has("pay_plans")} onCheckedChange={v => updateSite(i, { special: v === true, rules: structuredClone(d.policy) })} />قواعد مختلفة عن القواعد العامة { !subscription.has("pay_plans") && "— تحتاج باقة خطط الأجور" }</label>{!s.id && <Button variant="ghost" size="icon" aria-label={`حذف موقع ${i + 1}`} onClick={() => set("sites", d.sites.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}</div><div className="grid gap-4 sm:grid-cols-3"><Field label="اسم الموقع" value={s.name} onChange={name => updateSite(i, { name })} /><Field label="كود الموقع" value={s.code} onChange={code => updateSite(i, { code })} /><Field label="العنوان" value={s.address} onChange={address => updateSite(i, { address })} /><Field label="خط العرض" type="number" value={s.latitude === null ? "" : String(s.latitude)} onChange={v => updateSite(i, { latitude: v === "" ? null : Number(v) })} /><Field label="خط الطول" type="number" value={s.longitude === null ? "" : String(s.longitude)} onChange={v => updateSite(i, { longitude: v === "" ? null : Number(v) })} /><Field label="نطاق البصمة بالمتر" type="number" value={String(s.radius_meters)} onChange={v => updateSite(i, { radius_meters: Number(v) })} /></div>{s.special && <><div className="flex flex-wrap gap-4"><label className="space-y-2 text-sm"><span>طريقة بصمة الموقع</span><select className={`${selectCls} block`} value={s.method ?? "inherit"} onChange={e => updateSite(i, { method: e.target.value === "inherit" ? null : e.target.value as AttendanceMethod })}><option value="inherit">نفس الشركة</option>{Object.entries(METHOD_LABELS).map(([k, label]) => <option key={k} value={k} disabled={!canMethod(k as AttendanceMethod)}>{label}</option>)}</select></label><div className="space-y-1"><Field label="بدل ثابت شهري لموظفي الموقع (جنيه) — اختياري" type="number" value={String(s.allowance)} onChange={v => updateSite(i, { allowance: Number(v) })} /><p className="text-xs text-muted-foreground">مبلغ يُضاف لراتب كل موظف في هذا الموقع، مثل بدل انتقال أو بدل مصنع. اتركه 0 إن لم يوجد.</p></div></div><h4 className="pt-2 font-semibold text-primary">قواعد الحضور والإجازات والجزاءات لهذا الموقع</h4><SiteRules site={s} onChange={rules => updateSite(i, { rules })} /></>}{!s.special && <p className="text-sm text-muted-foreground">يتبع القواعد العامة للشركة (الخطوة 2).</p>}</div>)}<Button variant="outline" disabled={busy} onClick={() => set("sites", [...d.sites, newSetupSite(d.policy)])}><Plus className="h-4 w-4" />إضافة موقع</Button></div>}

    {d.step === 3 && <div className="space-y-5"><div className="grid gap-4 sm:grid-cols-3"><Field label="يوم بداية دورة الراتب" type="number" value={String(d.policy.cycle_start_day)} onChange={v => setPolicy("cycle_start_day", Number(v))} /><Field label="قاسم الراتب بالأيام" type="number" value={String(d.policy.salary_day_divisor)} onChange={v => setPolicy("salary_day_divisor", Number(v))} /><Field label="ساعات يوم العمل" type="number" value={String(d.policy.work_hours_per_day)} onChange={v => setPolicy("work_hours_per_day", Number(v))} /></div>{cycle && <p>الدورة الحالية: <b dir="ltr">{cycle.from}</b> — <b dir="ltr">{cycle.to}</b></p>}<div className="border-s-4 border-primary bg-muted p-4 text-sm">التأمينات وضريبة كسب العمل تستخدم محرك الحسابات الحالي. قواعد التشغيل الجاهزة قابلة للتعديل وليست كلها التزامات قانونية. المرجع: قانون العمل 14/2025 والتأمينات 148/2019.</div>{!subscription.has("payroll") && <p className="text-sm text-muted-foreground">الرواتب غير مشمولة في الباقة الحالية؛ لن تتاح مسيرات الرواتب حتى تفعيلها.</p>}</div>}
    {d.step === 4 && <div className="space-y-4"><dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">الشركة والنشاط</dt><dd className="font-semibold">{d.company.name} · {d.company.activity || "غير مكتمل"}</dd></div><div><dt className="text-sm text-muted-foreground">المواقع</dt><dd>{d.sites.map(s => s.name).join("، ") || "لم تضاف مواقع"}</dd></div><div><dt className="text-sm text-muted-foreground">طريقة الحضور</dt><dd>{METHOD_LABELS[d.method]}</dd></div><div><dt className="text-sm text-muted-foreground">الموظفون من الملف</dt><dd>{employees.length}</dd></div></dl>{employees.length > 0 && <div className="max-h-64 overflow-auto"><table className="w-full text-start text-sm"><thead><tr><th>الكود</th><th>الاسم</th><th>الموقع</th><th>الأساسي</th></tr></thead><tbody>{employees.map(e => <tr key={e.code} className="border-b"><td className="py-2">{e.code}</td><td>{e.name}</td><td>{e.site || "—"}</td><td>{e.base}</td></tr>)}</tbody></table></div>}<Button disabled={busy} onClick={() => persist("completed")}><Check className="h-4 w-4" />اعتماد الإعدادات وتسكين الموظفين</Button>{results.map(r => <p key={r.code} className={r.ok ? "text-primary" : "text-destructive"}>{r.code}: {r.message}</p>)}</div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <footer className="flex flex-wrap gap-2 border-t pt-4"><Button variant="outline" disabled={busy} onClick={() => persist("draft")}><Save className="h-4 w-4" />حفظ المسودة</Button>{d.step > 0 && <Button variant="ghost" disabled={busy} onClick={() => set("step", d.step - 1)}>السابق</Button>}{d.step < 4 && <Button disabled={busy} onClick={() => set("step", d.step + 1)}>التالي</Button>}{setup.data.status === "skipped" && <Button variant="ghost" onClick={() => { window.location.assign("/dashboard"); }}>البدء بالمنصة</Button>}</footer>
  </section>;
}
function Field({ label, value, onChange, type = "text", disabled = false }: { label: string; value: string; onChange: (v: string) => void; type?: string; disabled?: boolean }) {
  return <label className="block min-w-0 space-y-2"><Label>{label}</Label><Input aria-label={label} type={type} step={type === "number" ? "any" : undefined} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} /></label>;
}
function SiteRules({ site, onChange }: { site: SetupSite; onChange: (r: SetupSite["rules"]) => void }) {
  const set = <K extends keyof SetupSite["rules"]>(k: K, v: SetupSite["rules"][K]) => onChange({ ...site.rules, [k]: v });
  const props = { draft: site.rules, set, canEdit: true, hasPlans: true, scope: "plan" as const };
  return <div className="space-y-5"><AttendanceTab {...props} /><LeaveTab {...props} /><PenaltiesTab {...props} /></div>;
}