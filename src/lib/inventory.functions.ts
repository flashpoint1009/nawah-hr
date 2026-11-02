import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inventoryCommandSchema } from "./inventory-rules";
export const getInventory = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [products, warehouses, balances, movements, manager] = await Promise.all([
    context.supabase.from("op_products").select("*").order("name"),
    context.supabase.from("op_warehouses").select("*").order("name"),
    context.supabase.from("op_stock_balances").select("*"),
    context.supabase.from("op_stock_movements").select("*").order("created_at", { ascending: false }).limit(1000),
    context.supabase.rpc("op_manager"),
  ]);
  if ([products, warehouses, balances, movements, manager].some(r => r.error)) throw new Error("تعذر تحميل المخزون");
  return { products: products.data ?? [], warehouses: warehouses.data ?? [], balances: balances.data ?? [], movements: movements.data ?? [], manager: manager.data === true };
});
export const saveInventory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => inventoryCommandSchema.parse(v)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("op_inventory_command", { _action: data.action, _data: data.data });
  if (result.error) throw new Error(result.error.message);
  return result.data;
});