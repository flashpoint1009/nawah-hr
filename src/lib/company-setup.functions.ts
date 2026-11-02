import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { companySetupSchema, completionErrors, newSetupSite, setupCanEdit, starterSetup } from "./company-setup";
import { normalizePolicy } from "./company-policy";
import { parseAttendanceConfig } from "./mobile-attendance";
import { effectivePolicy } from "./plan-policy";

export const loadCompanySetup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const allowed = await context.supabase.rpc("company_setup_owner");
  if (allowed.error) { console.error("company setup access", allowed.error); throw new Error("تعذر التحقق من صلاحية تهيئة الشركة"); }
  if (!allowed.data) throw new Error("تهيئة الشركة متاحة لمسؤول الشركة فقط");
  const scope = await context.supabase.rpc("current_tenant_id");
  if (!scope.data) throw new Error("الشركة غير متاحة");
  const t = scope.data;
  const [company, state, sites, shifts, policy, config, plans, items] = await Promise.all([
    context.supabase.from("tenants").select("*").eq("id", t).single(),
    context.supabase.from("hr_company_setup").select("*").eq("tenant_id", t).maybeSingle(),
    context.supabase.from("hr_sites").select("*").eq("tenant_id", t).eq("is_active", true),
    context.supabase.from("hr_shifts").select("*").eq("tenant_id", t).order("created_at"),
    context.supabase.from("payroll_settings").select("*").eq("tenant_id", t).maybeSingle(),
    context.supabase.rpc("mobile_attendance_config", { _tenant: t }),
    context.supabase.from("hr_pay_plans").select("*"), context.supabase.from("hr_pay_plan_items").select("*"),
  ]);
  if ([company, state, sites, shifts, policy, config, plans, items].some(r => r.error) || !company.data) throw new Error("تعذر تحميل بيانات التهيئة");
  const self = await context.supabase.from("profiles_access").select("job_title,hr_hidden,base_salary,non_taxable_salary").eq("id", context.userId).eq("tenant_id", t).single();
  if (self.error || !self.data) throw new Error("تعذر تحميل بيانات المسؤول");
  const cached = companySetupSchema.safeParse(state.data?.draft);
  let draft = cached.success ? cached.data : starterSetup(company.data.name);
  if (!cached.success || state.data?.status === "completed") {
    const c = company.data;
    draft = starterSetup(c.name);
    draft.company = { name: c.name, activity: c.activity ?? "", tax_id: c.tax_id ?? "", commercial_register: c.commercial_register ?? "", address: c.address ?? "", phone: c.phone ?? "", contact_name: c.contact_name ?? "", contact_email: c.contact_email ?? "" };
    draft.policy = normalizePolicy(policy.data);
    draft.method = parseAttendanceConfig(config.data).method;
    const sh = shifts.data?.find(s => s.id === draft.policy.default_shift_id) ?? shifts.data?.[0];
    if (sh) draft.shift = { id: sh.id, name: sh.name, start_time: sh.start_time.slice(0, 5), end_time: sh.end_time.slice(0, 5), grace_minutes: sh.grace_minutes, enabled: true };
    draft.sites = (sites.data ?? []).map(s => ({ ...newSetupSite(draft.policy), id: s.id, name: s.name, code: s.code, address: s.address ?? "", latitude: s.latitude, longitude: s.longitude, radius_meters: s.radius_meters, special: !!s.default_pay_plan_id || !!s.mobile_attendance_method, method: s.mobile_attendance_method as typeof draft.method | null, rules: effectivePolicy(draft.policy, plans.data?.find(p => p.id === s.default_pay_plan_id)), allowance: Number(items.data?.find(i => i.plan_id === s.default_pay_plan_id && i.label === "بدل الموقع")?.amount ?? 0) }));
  }
  if (state.data?.status === "completed" && cached.success) draft.employees = cached.data.employees;
  draft.responsible = state.data?.status !== "completed" && cached.success && cached.data.responsible?.user_id === context.userId
    ? cached.data.responsible
    : { user_id: context.userId, job_title: self.data.job_title ?? "", employed: !self.data.hr_hidden, base_salary: self.data.base_salary ?? 0, non_taxable_salary: self.data.non_taxable_salary ?? 0 };
  return { draft, revision: state.data?.revision ?? 0, status: state.data?.status ?? ((sites.data?.length ?? 0) > 0 ? "skipped" : "new"), capabilities: parseAttendanceConfig(config.data) };
});

export const saveCompanySetup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ draft: companySetupSchema, revision: z.number().int().min(0), action: z.enum(["draft", "skipped", "completed", "imported"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const [roles, master] = await Promise.all([context.supabase.from("user_roles").select("role").eq("user_id", context.userId), context.supabase.rpc("is_master", { _user: context.userId })]);
    if (roles.error || master.error || !setupCanEdit(roles.data?.map(r => r.role) ?? [], !!master.data)) throw new Error("غير مصرح");
    if (data.action === "completed") {
      const errors = completionErrors(data.draft);
      if (errors.length) throw new Error(errors[0]);
    }
    const draft = { ...data.draft, responsible: data.draft.responsible ? { ...data.draft.responsible, user_id: context.userId } : undefined };
    const result = await context.supabase.rpc("company_setup_command", { _draft: draft as unknown as Json, _revision: data.revision, _action: data.action });
    if (result.error) throw new Error(result.error.message);
    return { revision: result.data };
  });