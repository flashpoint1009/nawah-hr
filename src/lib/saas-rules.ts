import { z } from "zod";

export const demoSchema = z.object({
  contact_name: z.string().trim().min(2).max(100),
  company_name: z.string().trim().min(2).max(150),
  phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
  employee_count: z.coerce.number().int().min(1).max(1000000),
  callback_at: z.string().datetime(),
});
export function validCallback(value: string, now = Date.now()) {
  const time = Date.parse(value);
  return Number.isFinite(time) && time >= now && time <= now + 24 * 3600000;
}
export function canProvisionCompany(roles: readonly string[]) { return roles.includes("admin"); }
export function sameCompany(actorTenant: string, targetTenant: string) { return actorTenant === targetTenant; }
export const companyAccountSchema = z.object({
  tenant_id: z.string().uuid().optional(),
  company_name: z.string().trim().min(2).max(150),
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
  role: z.enum(["company_admin", "hr_manager"]),
});