import { canAccessApprovals, HR_ACCESS_ROLES } from "./role-rules";
import { SCREEN_CHOICES, screenAllowed, withinRole, type AccessContext, type ScreenChoice } from "./screen-access";
import { routeFeature, type Entitlement } from "./subscription-rules";

export type PreviewStaff = { roles: readonly string[]; canApprove: boolean; screens: readonly string[] | null };
export type PreviewReason = "allowed" | "role" | "plan" | "selection" | "parent";
export type PreviewScreen = ScreenChoice & { allowed: boolean; reason: PreviewReason };

/** Presentation simulation only: never supplies an identity to data queries. */
export function employeePreview(staff: PreviewStaff, has: (feature: Entitlement) => boolean) {
  const raw: AccessContext = { roles: staff.roles, canApprove: canAccessApprovals(staff.roles, staff.canApprove) };
  // useMe gates approval capability through the saved inbox choice first.
  const ctx = { ...raw, canApprove: screenAllowed("/inbox", raw, staff.screens) };
  const screens: PreviewScreen[] = SCREEN_CHOICES.map((choice) => {
    let reason: PreviewReason = "allowed";
    const feature = choice.feature ?? (choice.key.startsWith("/") ? routeFeature(choice.key) : null);
    if (!withinRole(choice, ctx)) reason = "role";
    else if (feature && !has(feature)) reason = "plan";
    else if (staff.screens !== null && !staff.screens.includes(choice.key)) reason = "selection";
    else if (choice.parent && !screenAllowed(choice.parent, ctx, staff.screens, has)) reason = "parent";
    return { ...choice, allowed: reason === "allowed", reason };
  });
  return { isHr: staff.roles.some((r) => HR_ACCESS_ROLES.some((h) => h === r)), screens };
}