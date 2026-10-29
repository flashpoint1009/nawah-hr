import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { governanceActionSchema } from "./master-governance-rules";

export const switchMasterCompany = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tenantId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("master_switch_company", { _tenant: data.tenantId });
    if (error) throw new Error("تعذر تبديل الشركة");
    return { ok: true };
  });
export const masterGovernanceAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => governanceActionSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("master_governance_action", {
      _action: data.action, _id: data.id ?? "00000000-0000-0000-0000-000000000000", _user: data.user_id ?? "00000000-0000-0000-0000-000000000000", _kind: data.kind ?? "",
      _approved: data.approved ?? false, _enabled: data.enabled ?? false, _reason: data.reason,
    });
    if (error) throw new Error(error.message);
    return { id };
  });
export const getMasterGovernance = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const verified = await context.supabase.rpc("is_master", { _user: context.userId });
    if (verified.error || verified.data !== true) throw new Error("متاح لحساب master فقط");
    const scope = await context.supabase.rpc("current_tenant_id");
    if (scope.error || !scope.data) throw new Error("اختر الشركة");
    const tenant = scope.data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [staff, emergencies, devices, runs, audit, policy] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,full_name,employee_code").eq("tenant_id", tenant).eq("is_active", true).order("full_name"),
      supabaseAdmin.from("hr_emergency_overrides").select("*").eq("tenant_id", tenant).order("created_at", { ascending: false }).limit(100),
      supabaseAdmin.from("registered_devices").select("*").eq("tenant_id", tenant).order("created_at", { ascending: false }),
      supabaseAdmin.from("payroll_runs").select("id,period_start,period_end,status").eq("tenant_id", tenant).order("created_at", { ascending: false }).limit(50),
      supabaseAdmin.from("hr_audit_log").select("id,actor_id,table_name,row_id,action,new_data,created_at").eq("tenant_id", tenant).gte("created_at", `${data.from}T00:00:00+02:00`).lte("created_at", `${data.to}T23:59:59+02:00`).order("created_at", { ascending: false }).limit(300),
      supabaseAdmin.from("payroll_settings").select("trusted_device_required").eq("tenant_id", tenant).maybeSingle(),
    ]);
    if ([staff, emergencies, devices, runs, audit, policy].some((r) => r.error)) throw new Error("تعذر تحميل مركز التحكم");
    return { tenant, staff: staff.data ?? [], emergencies: emergencies.data ?? [], devices: devices.data ?? [], runs: runs.data ?? [], audit: audit.data ?? [], deviceRequired: policy.data?.trusted_device_required ?? false };
  });