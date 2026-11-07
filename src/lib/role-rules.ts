/**
 * Pure rules for managing staff roles and branch scoping.
 * No React/DOM/DB imports — fully unit-testable.
 */

export const ASSIGNABLE_ROLES = ["admin", "company_admin", "hr_manager", "hr_clerk", "manager", "employee", "delivery_manager", "courier"] as const;
/** Roles that only make sense when the company has the delivery module. */
export const DELIVERY_ROLES: AssignableRole[] = ["delivery_manager", "courier"];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const ROLE_LABELS: Record<AssignableRole, string> = {
  admin: "مدير النظام",
  company_admin: "مدير الشركة",
  hr_manager: "مدير موارد بشرية",
  hr_clerk: "موظف موارد بشرية",
  manager: "مدير مباشر",
  employee: "موظف",
  delivery_manager: "مسؤول التوصيل",
  courier: "مندوب توصيل",
};

/** Roles that count as HR access (must stay in sync with hr-staff.functions.ts HR_ROLES). */
export const HR_ACCESS_ROLES: AssignableRole[] = ["admin", "company_admin", "hr_manager", "hr_clerk"];

/** Inbox access is separate from full HR access; reporting links remain authoritative. */
export function canAccessApprovals(roles: readonly string[], hasDirectReports: boolean): boolean {
  return hasDirectReports || roles.some((r) => HR_ACCESS_ROLES.some((hr) => hr === r));
}

export function canDecideClearance(isHr: boolean, isDirectReport: boolean, isSelf: boolean, stepKey: string, roles: readonly string[] = []): boolean {
  return !isSelf && (isHr || (isDirectReport && stepKey === "manager")
    || (stepKey === "sales" && roles.includes("manager")) || (stepKey === "fleet" && roles.includes("delivery_manager")));
}

export function isAssignableRole(r: string): r is AssignableRole {
  return (ASSIGNABLE_ROLES as readonly string[]).includes(r);
}

/**
 * Can `actorRoles` grant or revoke `targetRole` on another user?
 * - Only admins may touch the admin role (grant or revoke).
 * - HR access (admin/hr_manager/hr_clerk) may manage the non-admin roles.
 */
export function canManageRole(actorRoles: string[], targetRole: string): boolean {
  if (!isAssignableRole(targetRole)) return false;
  const isAdmin = actorRoles.includes("admin");
  const isHr = actorRoles.some((r) => HR_ACCESS_ROLES.includes(r as AssignableRole));
  if (["admin", "company_admin", "hr_manager"].includes(targetRole)) return isAdmin;
  return isHr;
}

/** A user may never revoke their own admin role (locks the tenant out). */
export function canRevokeSelf(actorId: string, targetUserId: string, role: string): boolean {
  return !(actorId === targetUserId && role === "admin");
}

/** The effective role set after granting/revoking one role. */
export function nextRoles(current: string[], role: AssignableRole, grant: boolean): string[] {
  const set = new Set(current.filter(isAssignableRole));
  if (grant) set.add(role);
  else set.delete(role);
  return [...set];
}
