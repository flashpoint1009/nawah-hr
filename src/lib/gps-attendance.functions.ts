import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accuracyAcceptable, checkPunchLocation, decidePunch, type GeoSite, type PunchRule } from "./gps-attendance";
import { activeEmergency, deviceAllowsPunch } from "./master-governance-rules";

const punchSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().min(0).max(100000).nullable().optional(),
  device_id: z.string().uuid(),
});

/** Employee records attendance from the mobile portal with GPS, geofenced against the company's active sites. */
export const recordGpsPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => punchSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles").select("tenant_id, is_active").eq("id", context.userId).single();
    if (profileError || !profile?.tenant_id || profile.is_active === false) throw new Error("حسابك غير مفعّل");

    const { data: settings } = await context.supabase
      .from("payroll_settings").select("gps_attendance_enabled,trusted_device_required").eq("tenant_id", profile.tenant_id).maybeSingle();
    if (!settings?.gps_attendance_enabled) throw new Error("تسجيل الحضور بالموقع غير مفعّل لشركتك");

    if (!accuracyAcceptable(data.accuracy_m ?? null)) throw new Error("دقة تحديد الموقع ضعيفة؛ حاول في مكان مفتوح");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    const [device, emergencies] = await Promise.all([
      supabaseAdmin.from("registered_devices").select("status").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).eq("device_fingerprint", data.device_id).maybeSingle(),
      supabaseAdmin.from("hr_emergency_overrides").select("kind,day,revoked_at").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).eq("day", today),
    ]);
    if (device.error || emergencies.error) throw new Error("تعذر التحقق من تصريح البصمة");
    if (!deviceAllowsPunch(settings.trusted_device_required, device.data?.status ?? null)) throw new Error("الجهاز غير معتمد؛ راجع الإدارة لاعتماده");
    const locationOverride = emergencies.data?.some((r) => r.kind === "location" && activeEmergency(r, today));
    const { data: sites, error: sitesError } = await supabaseAdmin
      .from("hr_sites").select("id, name, latitude, longitude, radius_meters, is_active")
      .eq("tenant_id", profile.tenant_id).eq("is_active", true);
    if (sitesError) throw new Error("تعذّر قراءة مواقع الشركة");

    const { data: rule } = await supabaseAdmin
      .from("hr_punch_rules").select("mode, site_id, zone_lat, zone_lng, zone_radius_m")
      .eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).maybeSingle();
    const check = checkPunchLocation(rule as PunchRule, data.lat, data.lng, (sites ?? []) as GeoSite[]);
    if (!check.ok && !locationOverride) throw new Error(check.error);
    const site = { name: locationOverride ? "تصريح موقع يومي من master" : check.ok ? check.place : "الموقع" };

    const { data: existing } = await supabaseAdmin
      .from("hr_attendance").select("id, check_in_at, check_out_at")
      .eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).eq("date", today).maybeSingle();

    const kind = decidePunch(existing);
    if (!kind) throw new Error("سجّلت حضورك وانصرافك اليوم بالفعل");

    const now = new Date().toISOString();
    const patch = kind === "check_in"
      ? { check_in_at: now, check_in_lat: data.lat, check_in_lng: data.lng, status: "present", source: "mobile" }
      : { check_out_at: now, check_out_lat: data.lat, check_out_lng: data.lng, source: "mobile" };

    const result = existing
      ? await supabaseAdmin.from("hr_attendance").update(patch).eq("id", existing.id)
      : await supabaseAdmin.from("hr_attendance").insert({
          tenant_id: profile.tenant_id, user_id: context.userId, date: today, ...patch,
        });
    if (result.error) throw new Error("تعذّر تسجيل البصمة؛ حاول مرة أخرى");

    return { kind, site: site.name, date: today };
  });
