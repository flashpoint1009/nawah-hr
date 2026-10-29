import { z } from "zod";
export const emergencyKinds = ["location", "late"] as const;
export const emergencyLabels = { location: "بصمة خارج الموقع لليوم", late: "تبرير تأخير اليوم" };
export const governanceActionSchema = z.object({
  action: z.enum(["emergency", "revoke_emergency", "device", "device_policy", "reopen"]),
  id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  kind: z.enum(emergencyKinds).optional(),
  approved: z.boolean().optional(),
  enabled: z.boolean().optional(),
  reason: z.string().trim().min(3, "اكتب سببًا واضحًا").max(500),
}).superRefine((d, ctx) => {
  if (d.action === "emergency" && (!d.user_id || !d.kind) || ["device", "reopen", "revoke_emergency"].includes(d.action) && !d.id || d.action === "device" && d.approved === undefined || d.action === "device_policy" && d.enabled === undefined) ctx.addIssue({ code: "custom", message: "بيانات العملية غير مكتملة" });
});
export function activeEmergency(row: { day: string; revoked_at: string | null }, today: string) { return row.day === today && !row.revoked_at; }
export function canReopenPayroll(status: string) { return status === "finalized"; }
export function deviceAllowsPunch(enforced: boolean, status: string | null) { return !enforced || status === "approved"; }