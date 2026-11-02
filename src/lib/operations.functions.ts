import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { taskSchema, taskLimitsSchema, salesItemSchema, formSchema } from "./operations-rules";
import { commissionPlanSchema } from "./commission-rules";
const id = z.string().uuid();
const taskCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), data: taskSchema }),
  z.object({ action: z.literal("limits"), data: taskLimitsSchema }),
  z.object({ action: z.enum(["start", "approve"]), data: z.object({ id }) }),
  z.object({ action: z.literal("submit"), data: z.object({ id, notes: z.string().max(2000), proof_url: z.string().max(300).optional() }) }),
  z.object({ action: z.enum(["return", "cancel"]), data: z.object({ id, notes: z.string().trim().min(3).max(2000) }) }),
]);
export const getTaskWorkspace = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [tasks, limits, manager] = await Promise.all([context.supabase.from("op_tasks").select("*").order("due_date", { ascending: false }).limit(1000), context.supabase.from("op_task_limits").select("*").maybeSingle(), context.supabase.rpc("op_manager")]);
  if (tasks.error || limits.error || manager.error) throw new Error("تعذّر تحميل المهام");
  const people = manager.data ? await context.supabase.from("profiles_access").select("id,full_name").eq("is_active", true).eq("hr_hidden", false) : { data: [], error: null };
  if (people.error) throw new Error("تعذّر تحميل الموظفين");
  return { tasks: tasks.data, limits: limits.data, manager: manager.data === true, people: people.data ?? [], userId: context.userId };
});
export const saveTask = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => taskCommand.parse(v)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("op_task_command", { _action: data.action, _data: data.data });
  if (result.error) throw new Error(result.error.message);
  return result.data;
});
const salesCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("customer"), data: z.object({ name: z.string().trim().min(2).max(150), phone: z.string().max(30), address: z.string().max(500), route_name: z.string().max(100), rep_id: id }) }),
  z.object({ action: z.literal("visit"), data: z.object({ customer_id: id, visit_date: z.string().date() }) }),
  z.object({ action: z.literal("order"), data: z.object({ customer_id: id, items: z.array(salesItemSchema).min(1).max(50) }) }),
  z.object({ action: z.literal("visit_complete"), data: z.object({ id, notes: z.string().trim().min(3).max(2000) }) }),
  z.object({ action: z.enum(["approve", "prepare", "deliver"]), data: z.object({ id }) }),
  z.object({ action: z.literal("cancel"), data: z.object({ id, notes: z.string().trim().min(3).max(2000) }) }),
  z.object({ action: z.literal("collect"), data: z.object({ id, amount: z.coerce.number().positive().max(100000000), receipt: z.string().trim().min(2).max(100) }) }),
]);
export const getSalesWorkspace = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [customers, visits, orders, collections, manager] = await Promise.all([context.supabase.from("op_customers").select("*").order("name").limit(1000), context.supabase.from("op_visits").select("*").order("visit_date", { ascending: false }).limit(1000), context.supabase.from("op_sales_orders").select("*").order("created_at", { ascending: false }).limit(1000), context.supabase.from("op_collections").select("*").order("created_at", { ascending: false }).limit(1000), context.supabase.rpc("op_manager")]);
  if (customers.error || visits.error || orders.error || collections.error || manager.error) throw new Error("تعذّر تحميل المبيعات");
  const people = manager.data ? await context.supabase.from("profiles_access").select("id,full_name,manager_id").eq("is_active", true).eq("hr_hidden", false) : { data: [], error: null };
  if (people.error) throw new Error("تعذّر تحميل الموظفين");
  return { customers: customers.data, visits: visits.data, orders: orders.data, collections: collections.data, manager: manager.data === true, people: people.data ?? [], userId: context.userId };
});
export const saveSales = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => salesCommand.parse(v)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("op_sales_command", { _action: data.action, _data: data.data });
  if (result.error) throw new Error(result.error.message);
  return result.data;
});
const customerImport = z.object({ rows: z.array(z.object({ row: z.number().int().min(1), name: z.string().trim().min(2).max(150), phone: z.string().max(30), address: z.string().max(300), route_name: z.string().max(100), rep_code: z.string().trim().min(1).max(40) })).min(1).max(500) });
/** Sales managers: add customers and their visit routes from a reviewed Excel file; the database matches rep codes inside the company and skips duplicates. */
export const importSalesCustomers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => customerImport.parse(v)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("op_import_customers", { _rows: data.rows });
  if (result.error) throw new Error(result.error.message);
  const out = result.data as { inserted: number; skipped: { row: number; name: string; reason: string }[] };
  return { inserted: Number(out.inserted ?? 0), skipped: Array.isArray(out.skipped) ? out.skipped : [] };
});
const formCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), data: formSchema }),
  z.object({ action: z.literal("publish"), data: z.object({ id, published: z.boolean() }) }),
  z.object({ action: z.literal("submit"), data: z.object({ id, answers: z.record(z.string(), z.union([z.string().max(2000), z.number()])) }) }),
  z.object({ action: z.literal("approve"), data: z.object({ id }) }),
  z.object({ action: z.literal("reject"), data: z.object({ id, reason: z.string().trim().min(3).max(2000) }) }),
]);
export const getFormsWorkspace = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [forms, requests, manager] = await Promise.all([context.supabase.from("op_forms").select("*").order("created_at", { ascending: false }).limit(500), context.supabase.from("op_form_requests").select("*").order("created_at", { ascending: false }).limit(1000), context.supabase.rpc("op_manager")]);
  if (forms.error || requests.error || manager.error) throw new Error("تعذّر تحميل النماذج");
  let people: { id: string | null; full_name: string | null }[] = [];
  if (manager.data) {
    const roles = await context.supabase.from("user_roles").select("user_id").in("role", ["company_admin", "hr_manager", "hr_clerk", "manager"]);
    if (roles.error) throw new Error("تعذّر تحميل المعتمدين");
    if (roles.data.length) {
      const profiles = await context.supabase.from("profiles_access").select("id,full_name").eq("is_active", true).eq("hr_hidden", false).in("id", roles.data.map(r => r.user_id));
      if (profiles.error) throw new Error("تعذّر تحميل المعتمدين");
      people = profiles.data;
    }
  }
  return { forms: forms.data, requests: requests.data, manager: manager.data === true, people, userId: context.userId };
});
export const saveForm = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => formCommand.parse(v)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("op_form_command", { _action: data.action, _data: data.data });
  if (result.error) throw new Error(result.error.message);
  return result.data;
});export const getCommissionPlan = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const res = await context.supabase.from("op_commission_plans").select("model,config,updated_at").maybeSingle();
  if (res.error) throw new Error("تعذّر تحميل خطة العمولات");
  return res.data ? { model: res.data.model, config_json: JSON.stringify(res.data.config), updated_at: res.data.updated_at } : null;
});
export const saveCommissionPlan = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => commissionPlanSchema.parse(v)).handler(async ({ data, context }) => {
  const res = await context.supabase.rpc("op_save_commission_plan", { _model: data.model, _config: data.config });
  if (res.error) throw new Error(res.error.message);
  return { ok: true };
});

const coord = z.number().finite();
const fieldCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("route_days"), data: z.object({ id, days: z.array(z.number().int().min(0).max(6)).max(7), lat: coord.min(-90).max(90).nullable(), lng: coord.min(-180).max(180).nullable() }) }),
  z.object({ action: z.literal("checkin"), data: z.object({ customer_id: id, lat: coord.min(-90).max(90), lng: coord.min(-180).max(180) }) }),
  z.object({ action: z.literal("checkout"), data: z.object({ id, outcome: z.enum(["order", "collection", "no_order", "closed"]), notes: z.string().max(2000) }) }),
  z.object({ action: z.literal("deliver_signed"), data: z.object({ id, receiver_name: z.string().trim().min(2).max(100), signature_path: z.string().max(300) }) }),
]);
/** Field sales: weekly route days, GPS check-in/out of visits, and signed delivery; the database re-checks rep/manager and tenant. */
export const saveField = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => fieldCommand.parse(v)).handler(async ({ data, context }) => {
  const res = await context.supabase.rpc("op_field_command", { _action: data.action, _data: data.data });
  if (res.error) throw new Error(res.error.message);
  return res.data;
});
