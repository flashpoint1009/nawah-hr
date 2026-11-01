import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canEdit, findTable, validReason } from "./data-center";

async function authorizeMaster(client: { rpc: (name: "is_master", args: { _user: string }) => any }, id: string) {
  const { data, error } = await client.rpc("is_master", { _user: id });
  if (error || data !== true) throw new Error("متاح لمالك المنصة فقط");
}

const base = z.object({ tenant_id: z.string().uuid(), table: z.string().min(1).max(60) });

export const listCompanyRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => base.extend({ search: z.string().max(80).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    await authorizeMaster(context.supabase, context.userId);
    const t = findTable(data.table);
    if (!t) throw new Error("جدول غير مسموح");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error, count } = await (supabaseAdmin.from(t.key as "profiles") as any)
      .select(t.columns.join(","), { count: "exact" })
      .eq("tenant_id", data.tenant_id)
      .order(t.order, { ascending: false })
      .limit(200);
    if (error) throw new Error("تعذّر قراءة البيانات");
    return { rows: (rows ?? []) as Record<string, string | number | boolean | null>[], count: count ?? 0 };
  });

export const fixCompanyRow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => base.extend({ id: z.string().uuid(), field: z.string(), value: z.string().max(200), reason: z.string().max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    await authorizeMaster(context.supabase, context.userId);
    if (!canEdit(data.table, data.field)) throw new Error("هذا الحقل غير قابل للتعديل");
    if (!validReason(data.reason)) throw new Error("اكتب سببًا واضحًا (١٠ أحرف على الأقل)");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const tbl = supabaseAdmin.from(data.table as "profiles") as any;
    const { data: old } = await tbl.select("*").eq("id", data.id).eq("tenant_id", data.tenant_id).maybeSingle();
    if (!old) throw new Error("السجل غير موجود في هذه الشركة");
    const { error } = await (supabaseAdmin.from(data.table as "profiles") as any).update({ [data.field]: data.value }).eq("id", data.id).eq("tenant_id", data.tenant_id);
    if (error) throw new Error(`تعذّر التعديل: ${error.message}`);
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: data.tenant_id, table_name: data.table, row_id: data.id, action: "master_fix", actor_id: context.userId, old_data: old, new_data: { [data.field]: data.value, reason: data.reason } });
    return { ok: true };
  });

export const deleteCompanyRow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => base.extend({ id: z.string().uuid(), reason: z.string().max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    await authorizeMaster(context.supabase, context.userId);
    if (!findTable(data.table) || data.table === "profiles") throw new Error("حذف الموظفين غير مسموح من هنا؛ عطّل الموظف بدلًا من ذلك");
    if (!validReason(data.reason)) throw new Error("اكتب سببًا واضحًا (١٠ أحرف على الأقل)");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: old } = await (supabaseAdmin.from(data.table as "hr_attendance") as any).select("*").eq("id", data.id).eq("tenant_id", data.tenant_id).maybeSingle();
    if (!old) throw new Error("السجل غير موجود في هذه الشركة");
    const { error } = await (supabaseAdmin.from(data.table as "hr_attendance") as any).delete().eq("id", data.id).eq("tenant_id", data.tenant_id);
    if (error) throw new Error(`تعذّر الحذف: ${error.message}`);
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: data.tenant_id, table_name: data.table, row_id: data.id, action: "master_delete", actor_id: context.userId, old_data: old, new_data: { reason: data.reason } });
    return { ok: true };
  });
