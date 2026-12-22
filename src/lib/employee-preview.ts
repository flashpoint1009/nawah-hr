import { canAccessApprovals, HR_ACCESS_ROLES } from "./role-rules";
import { SCREEN_CHOICES, screenAllowed, screenGateReason, type AccessContext, type ScreenChoice, type ScreenGateReason } from "./screen-access";
import type { Entitlement } from "./subscription-rules";

export type PreviewStaff = { roles: readonly string[]; canApprove: boolean; screens: readonly string[] | null };
export type PreviewReason = ScreenGateReason;
export type PreviewScreen = ScreenChoice & { allowed: boolean; reason: PreviewReason };

/** Presentation simulation only: never supplies an identity to data queries. */
export function employeePreview(staff: PreviewStaff, has: (feature: Entitlement) => boolean) {
  const raw: AccessContext = { roles: staff.roles, canApprove: canAccessApprovals(staff.roles, staff.canApprove) };
  // useMe gates approval capability through the saved inbox choice first.
  const ctx = { ...raw, canApprove: screenAllowed("/inbox", raw, staff.screens) };
  // Same gate the live route guard uses, so a preview never promises a screen the app refuses.
  const screens: PreviewScreen[] = SCREEN_CHOICES.map((choice) => {
    const gate = screenGateReason(choice.key, ctx, staff.screens, has);
    return { ...choice, allowed: gate.allowed, reason: gate.reason };
  });
  return { isHr: staff.roles.some((r) => HR_ACCESS_ROLES.some((h) => h === r)), screens };
}
