import { z } from "zod";
export const taskLimitsSchema = z.object({ daily_min: z.coerce.number().int().min(0).max(10000), daily_max: z.coerce.number().int().min(0).max(10000) }).refine(v => v.daily_max === 0 || v.daily_max >= v.daily_min, "الحد الأقصى أقل من المستهدف");
export function canAssignTask(max: number, assigned: number) { return max === 0 || assigned < max; }
export const taskSchema = z.object({ title: z.string().trim().min(2).max(150), description: z.string().max(2000).default(""), assignee_id: z.string().uuid(), due_date: z.string().date(), priority: z.enum(["normal", "high"]).default("normal"), proof_required: z.boolean().default(false) });
export const salesItemSchema = z.object({ name: z.string().trim().min(2).max(150), quantity: z.coerce.number().positive().max(100000), unit_price: z.coerce.number().positive().max(1000000), product_id: z.string().uuid().optional(), warehouse_id: z.string().uuid().optional() }).refine(v => !!v.product_id === !!v.warehouse_id, "اختر الصنف والمخزن معًا");
export function salesTotal(items: { quantity: number; unit_price: number }[]) { return items.reduce((s, i) => s + Math.round((i.quantity * i.unit_price + Number.EPSILON) * 100) / 100, 0); }
export function validCollection(total: number, paid: number, amount: number) { return amount > 0 && Math.round(amount * 100) <= Math.round((total - paid) * 100); }
export const fieldSchema = z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), label: z.string().trim().min(2).max(100), type: z.enum(["text", "number", "date", "select", "file"]), required: z.boolean(), options: z.array(z.string().trim().min(1).max(100)).max(30).default([]) }).refine(f => f.type !== "select" || f.options.length > 0, "أضف اختيارات القائمة");
export type FormField = z.infer<typeof fieldSchema>;
export const formSchema = z.object({ title: z.string().trim().min(2).max(150), fields: z.array(fieldSchema).min(1).max(30), approvers: z.array(z.string().uuid()).min(1).max(5) }).refine(v => new Set(v.fields.map(f => f.key)).size === v.fields.length && new Set(v.approvers).size === v.approvers.length, "حقول أو معتمدون مكررون");
export function canDecideRequest(user: string, owner: string, status: string, chain: string[], step: number) { return status === "pending" && user !== owner && chain[step - 1] === user; }
export const OP_STATUS: Record<string, string> = { assigned: "مُسندة", in_progress: "قيد التنفيذ", submitted: "بانتظار المراجعة", completed: "مكتملة", cancelled: "ملغاة", planned: "مخططة", pending: "بانتظار الاعتماد", approved: "معتمدة", prepared: "جاهزة للتسليم", delivered: "تم التسليم", rejected: "مرفوضة" };
/** Form attachments: PDF or photo up to 10 MB, stored privately under <tenant>/<user>/. */
export const FORM_FILE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const FORM_FILE_MAX_BYTES = 10 * 1024 * 1024;
export function formFileError(file: { type: string; size: number }): string | null {
  if (!FORM_FILE_TYPES[file.type]) return "المرفق يجب أن يكون PDF أو صورة (JPG / PNG / WEBP)";
  if (file.size > FORM_FILE_MAX_BYTES) return "حجم المرفق أكبر من 10 ميجابايت";
  return null;
}
export function formFilePath(tenantId: string, userId: string, type: string, id: string): string {
  return `${tenantId}/${userId}/${id}.${FORM_FILE_TYPES[type] ?? "bin"}`;
}
