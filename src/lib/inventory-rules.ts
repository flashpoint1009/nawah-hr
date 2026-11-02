import { z } from "zod";
const id = z.string().uuid();
const quantity = z.coerce.number().positive().max(100000000).multipleOf(0.001);
export const inventoryCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("product"), data: z.object({ code: z.string().trim().min(1).max(40), name: z.string().trim().min(2).max(150), unit: z.string().trim().min(1).max(30), unit_price: z.coerce.number().positive().max(1000000) }) }),
  z.object({ action: z.literal("warehouse"), data: z.object({ name: z.string().trim().min(2).max(150), address: z.string().max(500) }) }),
  z.object({ action: z.enum(["receive", "adjust", "transfer"]), data: z.object({ warehouse_id: id, product_id: id, destination_id: id.optional(), quantity, reason: z.string().trim().min(3).max(1000) }) }),
]);
export function stockAvailable(quantity: number, reserved: number) { return Math.round((quantity - reserved) * 1000) / 1000; }
export function inventoryEffect(previous: string, next: string, quantity: number) {
  if (previous === "pending" && next === "approved") return { quantity: 0, reserved: quantity };
  if (previous === "prepared" && next === "delivered") return { quantity: -quantity, reserved: -quantity };
  if (["approved", "prepared"].includes(previous) && next === "cancelled") return { quantity: 0, reserved: -quantity };
  return { quantity: 0, reserved: 0 };
}
export const STOCK_KIND: Record<string, string> = { receive: "توريد", adjust: "جرد", transfer_in: "تحويل وارد", transfer_out: "تحويل صادر", reserve: "حجز طلب", release: "فك حجز", issue: "صرف طلب" };