import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const registerPunchDevice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ fingerprint: z.string().uuid(), model: z.string().max(180) }).parse(input))
  .handler(async ({ data, context }) => {
    const profile = await context.supabase.from("profiles").select("tenant_id,is_active").eq("id", context.userId).single();
    if (profile.error || !profile.data?.is_active) throw new Error("حساب غير مفعّل");
    const existing = await context.supabase.from("registered_devices").select("id,status").eq("user_id", context.userId).eq("device_fingerprint", data.fingerprint).maybeSingle();
    if (existing.error) throw new Error("تعذر التحقق من الجهاز");
    if (existing.data) return existing.data;
    const created = await context.supabase.from("registered_devices").insert({ user_id: context.userId, tenant_id: profile.data.tenant_id, device_fingerprint: data.fingerprint, device_model: data.model, status: "pending" }).select("id,status").single();
    if (created.error || !created.data) throw new Error("تعذر تسجيل الجهاز");
    return created.data;
  });