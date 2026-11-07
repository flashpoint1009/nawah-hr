import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accuracyAcceptable, assignedSiteRule, checkPunchLocation, type GeoSite, type PunchRule } from "./gps-attendance";
import { methodAvailable, needsGps, needsSelfie, parseAttendanceConfig, validSelfie } from "./mobile-attendance";
import { screenAllowed } from "./screen-access";
import { activeEmergency, deviceAllowsPunch } from "./master-governance-rules";

const punchSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy_m: z.number().min(0).max(100000).nullable().optional(),
  device_id: z.string().uuid(),
  selfie: z.string().max(2800000).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
});

/** Advisory check only: never commits a punch, and never returns private site coordinates. */
export const checkMobileLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => punchSchema.pick({ lat: true, lng: true, accuracy_m: true }).required({ lat: true, lng: true }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile, error } = await context.supabase.from("profiles").select("tenant_id,is_active,hr_hidden,site_id").eq("id", context.userId).single();
    if (error || !profile?.tenant_id || profile.is_active === false || profile.hr_hidden) throw new Error("حسابك غير مفعّل للحضور");
    const [config, access, ceiling, feature] = await Promise.all([
      context.supabase.rpc("mobile_attendance_config", { _tenant: profile.tenant_id }),
      context.supabase.rpc("my_screen_access"), context.supabase.rpc("my_company_blocked_screens"),
      context.supabase.rpc("tenant_has_feature", { _tenant: profile.tenant_id, _feature: "attendance" }),
    ]);
    if ([config, access, ceiling, feature].some(r => r.error)) throw new Error("تعذر التحقق من صلاحيات الحضور");
    const selected = Array.isArray(access.data) ? access.data.filter((v): v is string => typeof v === "string") : null;
    const blocked = Array.isArray(ceiling.data) ? ceiling.data.filter((v): v is string => typeof v === "string") : [];
    const method = parseAttendanceConfig(config.data);
    if (!feature.data || !screenAllowed("self:attendance", { roles: [], canApprove: false, blocked }, selected) || !methodAvailable(method) || !needsGps(method.method)) throw new Error("فحص الموقع غير مطلوب أو غير متاح");
    if (!accuracyAcceptable(data.accuracy_m)) return { ok: false, message: "دقة الموقع غير كافية؛ حاول في مكان مفتوح" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    const [sites, rule, overrides] = await Promise.all([
      supabaseAdmin.from("hr_sites").select("id,name,latitude,longitude,radius_meters,is_active").eq("tenant_id", profile.tenant_id).eq("is_active", true),
      supabaseAdmin.from("hr_punch_rules").select("mode,site_id,zone_lat,zone_lng,zone_radius_m").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).maybeSingle(),
      supabaseAdmin.from("hr_emergency_overrides").select("kind,day,revoked_at").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).eq("day", today),
    ]);
    if (sites.error || rule.error || overrides.error) throw new Error("تعذر فحص نطاق الحضور");
    const check = checkPunchLocation(assignedSiteRule(rule.data as PunchRule, profile.site_id, (sites.data ?? []) as GeoSite[]), data.lat, data.lng, sites.data ?? []);
    if (rule.data?.mode !== "exempt" && overrides.data?.some(r => r.kind === "location" && activeEmergency(r, today))) return { ok: true, message: "تصريح موقع يومي ساري" };
    return { ok: check.ok, message: check.ok ? `داخل النطاق المسموح · ${check.place}` : check.error };
  });

/** Employee records attendance from the mobile portal with GPS, geofenced against the company's active sites. */
export const recordGpsPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => punchSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles").select("tenant_id, is_active, hr_hidden, site_id").eq("id", context.userId).single();
    if (profileError || !profile?.tenant_id || profile.is_active === false || profile.hr_hidden) throw new Error("حسابك غير مفعّل للحضور");

    const [configResult, access, ceiling, feature] = await Promise.all([
      context.supabase.rpc("mobile_attendance_config", { _tenant: profile.tenant_id }),
      context.supabase.rpc("my_screen_access"), context.supabase.rpc("my_company_blocked_screens"),
      context.supabase.rpc("tenant_has_feature", { _tenant: profile.tenant_id, _feature: "attendance" }),
    ]);
    if ([configResult, access, ceiling, feature].some(r => r.error)) throw new Error("تعذر التحقق من صلاحيات الحضور");
    const selected = Array.isArray(access.data) ? access.data.filter((v): v is string => typeof v === "string") : null;
    const blocked = Array.isArray(ceiling.data) ? ceiling.data.filter((v): v is string => typeof v === "string") : [];
    if (!feature.data || !screenAllowed("self:attendance", { roles: [], canApprove: false, blocked }, selected)) throw new Error("الحضور غير متاح لحسابك");
    const config = parseAttendanceConfig(configResult.data);
    if (!methodAvailable(config)) throw new Error("طريقة الحضور غير متاحة لشركتك؛ راجع المسؤول");
    if (needsSelfie(config.method) && !data.selfie) throw new Error("التقط سيلفي لتسجيل الحضور");

    const { data: settings } = await context.supabase
      .from("payroll_settings").select("gps_attendance_enabled,trusted_device_required").eq("tenant_id", profile.tenant_id).maybeSingle();
    if (!settings) throw new Error("تعذر قراءة إعدادات الشركة");
    if (needsGps(config.method) && (data.lat == null || data.lng == null || !accuracyAcceptable(data.accuracy_m ?? null))) throw new Error("الموقع مطلوب بدقة مناسبة؛ حاول في مكان مفتوح");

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
    if (rule?.mode === "exempt") throw new Error("أنت معفى من تسجيل الحضور");
    const check = needsGps(config.method) && data.lat != null && data.lng != null
      ? checkPunchLocation(assignedSiteRule(rule as PunchRule, profile.site_id, (sites ?? []) as GeoSite[]), data.lat, data.lng, (sites ?? []) as GeoSite[])
      : { ok: true as const, place: "سيلفي بدون موقع" };
    if (!check.ok && !locationOverride) throw new Error(check.error);
    const site = { name: locationOverride ? "تصريح موقع يومي من master" : check.ok ? check.place : "الموقع" };

    let photo: string | null = null;
    if (needsSelfie(config.method) && data.selfie) {
      const bytes = Uint8Array.from(atob(data.selfie), ch => ch.charCodeAt(0));
      if (!validSelfie(bytes)) throw new Error("الصورة غير صالحة أو أكبر من ٢ ميجابايت");
      photo = `${profile.tenant_id}/${context.userId}/${crypto.randomUUID()}.jpg`;
      const upload = await supabaseAdmin.storage.from("attendance-selfies").upload(photo, bytes, { contentType: "image/jpeg", upsert: false });
      if (upload.error) throw new Error("تعذر حفظ السيلفي؛ حاول مرة أخرى");
    }
    const result = await supabaseAdmin.rpc("commit_mobile_punch", {
      _tenant: profile.tenant_id, _user: context.userId, _method: config.method,
      ...(needsGps(config.method) && data.lat != null && data.lng != null ? { _lat: data.lat, _lng: data.lng } : {}),
      ...(photo ? { _photo: photo } : {}),
    });
    if (result.error) {
      if (photo) await supabaseAdmin.storage.from("attendance-selfies").remove([photo]);
      throw new Error(result.error.message.includes("بالفعل") ? "سجلت حضورك وانصرافك بالفعل" : "تعذر تسجيل الحضور؛ راجع الطريقة أو الفترة المقفولة");
    }
    const recorded = z.object({ kind: z.enum(["check_in", "check_out"]), date: z.string() }).parse(result.data);
    return { ...recorded, site: site.name };
  });

/** Sends a punch captured on the phone while offline: real capture time and location, same checks as a live punch. GPS-only companies (a selfie needs a live connection). */
export const recordOfflinePunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    at: z.string().datetime(), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
    accuracy_m: z.number().min(0).max(100000).nullable(), device_id: z.string().uuid(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: profile, error } = await context.supabase.from("profiles").select("tenant_id,is_active,hr_hidden,site_id").eq("id", context.userId).single();
    if (error || !profile?.tenant_id || profile.is_active === false || profile.hr_hidden) throw new Error("حسابك غير مفعّل للحضور");
    const [configResult, access, ceiling, feature, settingsResult] = await Promise.all([
      context.supabase.rpc("mobile_attendance_config", { _tenant: profile.tenant_id }),
      context.supabase.rpc("my_screen_access"), context.supabase.rpc("my_company_blocked_screens"),
      context.supabase.rpc("tenant_has_feature", { _tenant: profile.tenant_id, _feature: "attendance" }),
      context.supabase.from("payroll_settings").select("trusted_device_required").eq("tenant_id", profile.tenant_id).maybeSingle(),
    ]);
    if ([configResult, access, ceiling, feature, settingsResult].some(r => r.error) || !settingsResult.data) throw new Error("تعذر التحقق من صلاحيات الحضور");
    const selected = Array.isArray(access.data) ? access.data.filter((v): v is string => typeof v === "string") : null;
    const blocked = Array.isArray(ceiling.data) ? ceiling.data.filter((v): v is string => typeof v === "string") : [];
    if (!feature.data || !screenAllowed("self:attendance", { roles: [], canApprove: false, blocked }, selected)) throw new Error("الحضور غير متاح لحسابك");
    const config = parseAttendanceConfig(configResult.data);
    if (!methodAvailable(config) || config.method !== "gps") throw new Error("البصمة بدون إنترنت متاحة لطريقة الموقع فقط");
    if (!accuracyAcceptable(data.accuracy_m)) throw new Error("دقة الموقع المحفوظ لم تكن كافية");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [device, sites, rule] = await Promise.all([
      supabaseAdmin.from("registered_devices").select("status").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).eq("device_fingerprint", data.device_id).maybeSingle(),
      supabaseAdmin.from("hr_sites").select("id,name,latitude,longitude,radius_meters,is_active").eq("tenant_id", profile.tenant_id).eq("is_active", true),
      supabaseAdmin.from("hr_punch_rules").select("mode,site_id,zone_lat,zone_lng,zone_radius_m").eq("tenant_id", profile.tenant_id).eq("user_id", context.userId).maybeSingle(),
    ]);
    if (device.error || sites.error || rule.error) throw new Error("تعذر التحقق من البصمة المحفوظة");
    if (!deviceAllowsPunch(settingsResult.data.trusted_device_required, device.data?.status ?? null)) throw new Error("الجهاز غير معتمد؛ راجع الإدارة لاعتماده");
    if (rule.data?.mode === "exempt") throw new Error("أنت معفى من تسجيل الحضور");
    const check = checkPunchLocation(assignedSiteRule(rule.data as PunchRule, profile.site_id, (sites.data ?? []) as GeoSite[]), data.lat, data.lng, (sites.data ?? []) as GeoSite[]);
    if (!check.ok) throw new Error(`البصمة المحفوظة خارج النطاق: ${check.error}`);
    const result = await supabaseAdmin.rpc("commit_mobile_punch_offline", { _tenant: profile.tenant_id, _user: context.userId, _method: "gps", _at: data.at, _lat: data.lat, _lng: data.lng });
    if (result.error) throw new Error(result.error.message.includes("بالفعل") ? "سجلت حضورك وانصرافك بالفعل" : result.error.message.includes("وقت") ? result.error.message : "تعذر اعتماد البصمة المحفوظة؛ الفترة مقفولة أو الطريقة تغيرت");
    const recorded = z.object({ kind: z.enum(["check_in", "check_out"]), date: z.string() }).parse(result.data);
    return { ...recorded, site: check.place };
  });
