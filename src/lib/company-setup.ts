import { z } from "zod";
import { DEFAULT_POLICY, validatePolicy, type CompanyPolicy } from "./company-policy";
import { attendanceMethodSchema } from "./mobile-attendance";
import { reviewEmployeeRows, type EmployeeImportRow } from "./employee-import";

const text = z.string().trim().max(250);
const policySchema = z.object({
  cycle_start_day: z.number(), weekend_days: z.array(z.number().int().min(0).max(6)), unrecorded_day_unpaid: z.boolean(),
  late_grace_mode: z.enum(["none", "daily", "monthly", "daily_monthly"]), late_monthly_grace_minutes: z.number(),
  early_leave_mode: z.enum(["with_late", "separate", "ignore"]), late_deduction_method: z.enum(["minutes", "tiers"]),
  late_tiers: z.array(z.object({ up_to: z.number().nullable(), days: z.number() })), default_shift_id: z.string().uuid().nullable(),
  free_forgotten_punches: z.number(), forgotten_punch_penalty_days: z.number(), annual_eligibility_months: z.number(),
  annual_monthly_accrual: z.number(), annual_monthly_limit: z.number(), annual_borrow_limit: z.number(),
  annual_min_days_per_request: z.number(), annual_max_days_per_request: z.number(), annual_notice_days: z.number(),
  casual_max_consecutive: z.number(), casual_max_per_year: z.number(), casual_auto_approve: z.boolean(),
  salary_day_divisor: z.number(), work_hours_per_day: z.number(),
  attendance_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
}).superRefine((p, ctx) => validatePolicy(p).forEach(message => ctx.addIssue({ code: "custom", message })));

export const setupSiteSchema = z.object({
  id: z.string().uuid().optional(), name: text.min(1, "اكتب اسم كل موقع أو احذف الموقع الفارغ"), code: text.min(1, "اكتب كود الموقع"), address: z.string().trim().max(1000),
  latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(),
  radius_meters: z.number().int().min(10).max(10000), special: z.boolean(),
  method: attendanceMethodSchema.nullable(), rules: policySchema,
  allowance: z.number().min(0).max(1000000),
}).superRefine((s, ctx) => {
  if ((s.latitude === null) !== (s.longitude === null)) ctx.addIssue({ code: "custom", message: "أدخل خط العرض والطول معًا" });
  if ((s.method === "gps" || s.method === "gps_selfie") && s.latitude === null) ctx.addIssue({ code: "custom", message: "طريقة الموقع تحتاج إحداثيات" });
});
export type SetupSite = z.infer<typeof setupSiteSchema>;
const employeeSchema = z.object({ row: z.number().int(), code: z.string().regex(/^[A-Za-z0-9-]{1,20}$/), name: text.min(1), phone: text, nationalId: text, hireDate: text, jobTitle: text, department: text, site: text, shift: text, email: text, base: z.number().min(0), nonTaxable: z.number().min(0), insuranceWage: z.number().min(0), insuranceNumber: text, bankAccount: text });
export const responsibleSchema = z.object({
  user_id: z.string().uuid().optional(), job_title: text,
  employed: z.boolean(), base_salary: z.number().min(0).max(1000000),
  non_taxable_salary: z.number().min(0).max(1000000),
}).superRefine((r, ctx) => {
  if (r.employed && !r.job_title) ctx.addIssue({ code: "custom", message: "اختر وظيفتك عند التسجيل كموظف" });
});
export const companySetupSchema = z.object({
  responsible: responsibleSchema.optional(),
  company: z.object({ name: text.min(1, "اسم الشركة مطلوب"), activity: text, tax_id: text, commercial_register: text, address: z.string().trim().max(1000), phone: text, contact_name: text, contact_email: z.union([z.literal(""), z.string().email().max(250)]) }),
  sites: z.array(setupSiteSchema).max(100),
  shift: z.object({ id: z.string().uuid().optional(), name: text, start_time: z.string().regex(/^\d{2}:\d{2}$/), end_time: z.string().regex(/^\d{2}:\d{2}$/), grace_minutes: z.number().int().min(0).max(120), enabled: z.boolean() }),
  policy: policySchema, method: attendanceMethodSchema,
  step: z.number().int().min(0).max(4),
  employees: z.array(employeeSchema).max(500).default([]),
}).superRefine((d, ctx) => {
  if (new Set(d.sites.map(s => s.code.toLowerCase())).size !== d.sites.length) ctx.addIssue({ code: "custom", message: "أكواد المواقع مكررة" });
  if (new Set(d.sites.map(s => s.name)).size !== d.sites.length) ctx.addIssue({ code: "custom", message: "أسماء المواقع مكررة" });
  if (d.shift.enabled && (!d.shift.name || d.shift.start_time === d.shift.end_time)) ctx.addIssue({ code: "custom", message: "اسم الوردية ومواعيد مختلفة مطلوبة" });
  for (const time of [d.shift.start_time, d.shift.end_time]) if (Number(time.slice(0, 2)) > 23 || Number(time.slice(3)) > 59) ctx.addIssue({ code: "custom", message: "توقيت غير صالح" });
});
export type CompanySetup = z.infer<typeof companySetupSchema>;
export function starterSetup(name: string): CompanySetup {
  return { company: { name, activity: "", tax_id: "", commercial_register: "", address: "", phone: "", contact_name: "", contact_email: "" }, sites: [], shift: { name: "الوردية الأساسية", start_time: "09:00", end_time: "17:00", grace_minutes: 15, enabled: true }, policy: structuredClone(DEFAULT_POLICY), method: "disabled", step: 0, employees: [] };
}
export function newSetupSite(policy: CompanyPolicy): SetupSite {
  return { name: "", code: "", address: "", latitude: null, longitude: null, radius_meters: 250, special: false, method: null, rules: structuredClone(policy), allowance: 0 };
}
/** Clear only unsaved operating choices; statutory math and saved history are never deleted. */
export function blankSetup(current: CompanySetup): CompanySetup {
  return { ...current, sites: [], shift: { name: "", start_time: "09:00", end_time: "17:00", grace_minutes: 0, enabled: false }, policy: { ...structuredClone(DEFAULT_POLICY), late_grace_mode: "none", late_monthly_grace_minutes: 0, forgotten_punch_penalty_days: 0, default_shift_id: null }, method: "disabled" };
}
export function setupCanEdit(roles: readonly string[], master: boolean) {
  return !master && roles.some(r => r === "company_admin" || r === "hr_manager");
}
export function completionErrors(d: CompanySetup): string[] {
  return [!d.company.activity && "نشاط الشركة مطلوب", !d.company.phone && "رقم التواصل مطلوب", !d.sites.length && "أضف موقع عمل واحدًا على الأقل", ...d.sites.map(s => !s.address && `عنوان ${s.name} مطلوب`)].filter((v): v is string => typeof v === "string");
}
/** Structured workbook only: all values are staged, not applied. No inferred tax or money rules. */
export function reviewSetupWorkbook(sheets: Record<string, Record<string, unknown>[]>, current: CompanySetup): { draft: CompanySetup; employees: EmployeeImportRow[]; errors: string[] } {
  const draft = structuredClone(current);
  const errors: string[] = [];
  for (const row of sheets["الشركة"] ?? []) {
    const key = String(row["الحقل"] ?? "");
    if (key in draft.company) (draft.company as Record<string, string>)[key] = String(row["القيمة"] ?? "");
  }
  const updates: Record<string, unknown> = {};
  for (const row of sheets["السياسة"] ?? []) {
    const key = String(row["الحقل"] ?? "");
    if (!(key in DEFAULT_POLICY)) { errors.push(`حقل سياسة غير معروف: ${key}`); continue; }
    try { updates[key] = JSON.parse(String(row["القيمة"])); } catch { errors.push(`قيمة غير صالحة: ${key}`); }
  }
  draft.policy = { ...draft.policy, ...updates };
  const siteRows = sheets["المواقع"];
  if (siteRows?.length) draft.sites = siteRows.map(row => ({ ...newSetupSite(draft.policy), name: String(row["الاسم"] ?? ""), code: String(row["الكود"] ?? ""), address: String(row["العنوان"] ?? ""), latitude: row["خط العرض"] === "" || row["خط العرض"] == null ? null : Number(row["خط العرض"]), longitude: row["خط الطول"] === "" || row["خط الطول"] == null ? null : Number(row["خط الطول"]), radius_meters: Number(row["النطاق"] || 250), special: row["قواعد خاصة"] === true || String(row["قواعد خاصة"]) === "نعم", method: row["طريقة البصمة"] ? String(row["طريقة البصمة"]) as SetupSite["method"] : null, allowance: Number(row["بدل الموقع"] || 0), rules: row["القواعد"] ? JSON.parse(String(row["القواعد"])) : structuredClone(draft.policy) }));
  const shift = sheets["الوردية"]?.[0];
  if (shift) draft.shift = { ...(String(shift["الاسم"] ?? "") === current.shift.name ? { id: current.shift.id } : {}), name: String(shift["الاسم"] ?? ""), start_time: String(shift["البداية"] ?? "09:00"), end_time: String(shift["النهاية"] ?? "17:00"), grace_minutes: Number(shift["السماح"] ?? 15), enabled: true };
  const parsed = companySetupSchema.safeParse(draft);
  if (!parsed.success) errors.push(...parsed.error.issues.map(i => i.message));
  const reviewed = reviewEmployeeRows(sheets["الموظفون"] ?? [], new Set());
  for (const r of reviewed) if (r.error) errors.push(`${r.code || r.row}: ${r.error}`);
  const employees = reviewed.flatMap(r => r.employee ? [r.employee] : []);
  for (const e of employees) if (e.site && !draft.sites.some(s => s.name === e.site)) errors.push(`${e.code}: موقع غير موجود ${e.site}`);
  draft.employees = employees;
  return { draft, employees, errors };
}