import { z } from "zod";

export const credentialRowSchema = z.object({
  code: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});
export type CredentialRow = z.infer<typeof credentialRowSchema>;
export const credentialBatchSchema = z.array(credentialRowSchema).min(1).max(10);
export function canImportCredentials(roles: string[]) {
  return roles.includes("admin") || roles.includes("company_admin");
}
export function canUpdateCredentials(actorId: string, targetId: string, actorRoles: string[], targetRoles: string[], actorTenant: string, targetTenant: string) {
  return canImportCredentials(actorRoles) && actorId !== targetId && actorTenant === targetTenant &&
    (actorRoles.includes("admin") || !targetRoles.some(r => ["admin", "company_admin", "developer"].includes(r)));
}
export function reviewCredentials(rows: Record<string, unknown>[]) {
  const codes = new Set<string>();
  const emails = new Set<string>();
  return rows.map((raw, index) => {
    const code = String(raw["كود الموظف"] ?? raw["employee_code"] ?? raw["code"] ?? "").trim();
    const email = String(raw["البريد الإلكتروني"] ?? raw["email"] ?? "").trim().toLowerCase();
    const password = raw["كلمة المرور"] ?? raw["password"];
    const parsed = credentialRowSchema.safeParse({code, email, password});
    let error = "";
    if (!code) error = "كود الموظف مطلوب";
    else if (!z.string().email().safeParse(email).success) error = "بريد غير صحيح";
    else if (typeof password !== "string" || password.length < 8 || password.length > 128) error = "كلمة المرور نص من ٨ إلى ١٢٨ حرفًا";
    else if (codes.has(code)) error = "كود مكرر في الملف";
    else if (emails.has(email)) error = "بريد مكرر في الملف";
    codes.add(code); emails.add(email);
    return { row: index + 2, code, email, error, credential: parsed.success && !error ? parsed.data : null };
  });
}