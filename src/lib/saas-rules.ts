import { z } from "zod";
import { ALL_MODULES, type ModuleKey } from "./subscription-rules";

export const demoSchema = z.object({
  contact_name: z.string().trim().min(2).max(100),
  company_name: z.string().trim().min(2).max(150),
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
  employee_count: z.coerce.number().int().min(1).max(1000000),
  callback_at: z.string().datetime(),
});
export const LEAD_CHALLENGES = ["البصمة والحضور", "حساب الرواتب", "متابعة المندوبين", "الكل معًا"] as const;
export const campaignLeadSchema = z.object({
  contact_name: z.string().trim().min(2).max(100),
  job_title: z.string().trim().min(2).max(100),
  company_name: z.string().trim().min(2).max(150),
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
  employee_count: z.coerce.number().int().min(1).max(1000000),
  challenge: z.enum(LEAD_CHALLENGES),
  city: z.string().trim().min(2).max(60),
  source: z.string().trim().regex(/^[a-z0-9_-]{1,40}$/).catch("start"),
});
/** The campaign contact form deliberately collects only a name and phone. */
export const quickCampaignLeadSchema = campaignLeadSchema.pick({ contact_name: true, phone: true, source: true });
export function validCallback(value: string, now = Date.now()) {
  const time = Date.parse(value);
  return Number.isFinite(time) && time >= now && time <= now + 24 * 3600000;
}
export function canProvisionCompany(roles: readonly string[]) { return roles.includes("admin"); }
export function sameCompany(actorTenant: string, targetTenant: string) { return actorTenant === targetTenant; }
/** Presentation-only exclusion of the retained demo; never used to deny tenant access. */
export function visibleMasterCompany(company: { id: string }): boolean {
  return company.id !== "00000000-0000-0000-0000-000000000001";
}
export const companyAccountSchema = z.object({
  tenant_id: z.string().uuid().optional(),
  company_name: z.string().trim().min(2).max(150),
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
  role: z.enum(["company_admin", "hr_manager"]),
});
/** Seats check for loading employees into a company: never exceed the plan's active-employee limit. */
export function seatsAvailable(limit: number, current: number, adding: number): boolean {
  return limit > 0 && current + adding <= limit;
}

export const buildCompanySchema = z.object({
  company_name: z.string().trim().min(2).max(150),
  email_domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/).max(120).optional().or(z.literal("")),
  commercial_register: z.string().trim().max(60).optional(),
  tax_id: z.string().trim().max(60).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
  activity: z.string().trim().max(100).optional(),
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
  role: z.enum(["company_admin", "hr_manager"]),
  plan_id: z.string().uuid(),
  modules: z.array(z.enum(ALL_MODULES as [ModuleKey, ...ModuleKey[]])).max(ALL_MODULES.length),
  blocked: z.array(z.string()).max(200),
});
export type BuildCompanyInput = z.infer<typeof buildCompanySchema>;
