import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canProvisionCompany, companyAccountSchema, demoSchema, campaignLeadSchema, quickCampaignLeadSchema, validCallback, buildCompanySchema, visibleMasterCompany } from "./saas-rules";
import { ALL_MODULES, type ModuleKey } from "./subscription-rules";
import { adminLoginEmails, companyEmailDomain, normalizeDomain } from "./login-email";

export const requestDemo = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => demoSchema.parse(input))
  .handler(async ({ data }) => {
    if (!validCallback(data.callback_at)) throw new Error("اختر موعدًا خلال الـ٢٤ ساعة القادمة");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("store_demo_request", {
      p_name: data.contact_name, p_company: data.company_name, p_phone: data.phone,
      p_count: data.employee_count, p_callback: data.callback_at,
    });
    if (error) throw new Error("تعذّر إرسال الطلب؛ تحقق من البيانات أو انتظر إذا أرسلت طلبًا حديثًا.");
    const { notifyOwnerOfLead } = await import("./owner-alerts");
    await notifyOwnerOfLead({ ...data, id, source: "site" }, supabaseAdmin);
    return { id };
  });

export const submitCampaignLead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => campaignLeadSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("store_campaign_lead", {
      p_name: data.contact_name, p_job_title: data.job_title, p_company: data.company_name, p_phone: data.phone,
      p_count: data.employee_count, p_challenge: data.challenge, p_city: data.city, p_source: data.source,
    });
    if (error) throw new Error("تعذّر إرسال الطلب؛ لو أرسلت طلبًا منذ قليل انتظر ربع ساعة.");
    const { notifyOwnerOfLead } = await import("./owner-alerts");
    await notifyOwnerOfLead({ ...data, id }, supabaseAdmin);
    return { id };
  });

export const submitQuickCampaignLead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => quickCampaignLeadSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("store_quick_campaign_lead", {
      p_name: data.contact_name, p_phone: data.phone, p_source: data.source,
    });
    if (error) throw new Error("تعذّر إرسال الطلب؛ لو أرسلت طلبًا منذ قليل انتظر ربع ساعة.");
    const { notifyOwnerOfLead } = await import("./owner-alerts");
    await notifyOwnerOfLead({ ...data, id, company_name: "", employee_count: null }, supabaseAdmin);
    return { id };
  });

async function authorize(client: { rpc: (name: "is_master", args: { _user: string }) => any }, id: string) {
  const { data, error } = await client.rpc("is_master", { _user: id });
  if (error || data !== true) throw new Error("متاح لحساب master فقط");
}

async function automaticCompanyDomain(admin: any, companyName: string, requested?: string | null, excludeTenant?: string): Promise<string> {
  const { data: tenants, error } = await admin.from("tenants").select("id,email_domain");
  if (error) throw new Error("تعذّر تجهيز نطاق الشركة");
  const others = (tenants ?? []).filter((t: { id: string }) => t.id !== excludeTenant);
  const domains = others.map((t: { email_domain: string | null }) => t.email_domain ?? "").filter(Boolean);
  if (requested?.trim()) {
    const domain = normalizeDomain(requested);
    if (domains.some((d: string) => normalizeDomain(d) === domain)) throw new Error("نطاق الدخول مستخدم لشركة أخرى");
    return domain;
  }
  return companyEmailDomain(companyName, domains);
}

function administratorEmails(manual: string | undefined, domain: string): string[] {
  return manual?.trim() ? [manual.trim().toLowerCase()] : adminLoginEmails(domain);
}
export const provisionMasterAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: readError } = await supabaseAdmin.from("hr_master_account").select("user_id").maybeSingle();
    if (readError || existing) throw new Error("حساب master موجود بالفعل أو تعذر التحقق");
    const { data: actor } = await context.supabase.from("profiles").select("tenant_id").eq("id", context.userId).single();
    if (!actor) throw new Error("الشركة غير محددة");
    const id = crypto.randomUUID();
    const email = "master@nawah.storhup.com";
    const permit = await supabaseAdmin.from("account_provisioning").insert({ email, user_id: id, tenant_id: actor.tenant_id, provisioned_by: context.userId });
    if (permit.error) throw new Error("تعذر تجهيز الحساب");
    const password = process.env['MASTER_INITIAL_PASSWORD'];
    if (!password) { await supabaseAdmin.from("account_provisioning").delete().eq("user_id", id); throw new Error("كلمة مرور master لم تُضبط"); }
    const created = await supabaseAdmin.auth.admin.createUser({ id, email, password, email_confirm: true, user_metadata: { full_name: "master" } });
    if (created.error || !created.data.user) {
      await supabaseAdmin.from("account_provisioning").delete().eq("user_id", id);
      throw new Error(`تعذر إنشاء master (${created.error?.code ?? "unknown"})`);
    }
    const role = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: "admin" });
    const profile = await supabaseAdmin.from("profiles").update({ full_name: "master", job_title: "مدير المنظومة", employee_code: "MASTER" }).eq("id", id);
    const bound = role.error || profile.error ? { error: true } : await supabaseAdmin.from("hr_master_account").insert({ singleton: true, user_id: id });
    if (bound.error) { await supabaseAdmin.auth.admin.deleteUser(id); throw new Error("تعذر تفعيل master؛ لم تُنقل الصلاحيات"); }
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: actor.tenant_id, actor_id: context.userId, table_name: "hr_master_account", row_id: id, action: "provision_master", new_data: { user_id: id } });
    return { user_id: id, email };
  });
export const listCompaniesAndDemos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [companies, demos, admins, plans, subscriptions, counts] = await Promise.all([
      supabaseAdmin.from("tenants").select("*").eq("is_platform", false).order("created_at", {ascending:false}),
      supabaseAdmin.from("demo_requests").select("*").order("created_at", {ascending:false}).limit(200),
      supabaseAdmin.from("user_roles").select("user_id,role").in("role",["company_admin","hr_manager"]),
      supabaseAdmin.from("subscription_plans").select("*").order("sort"),
      supabaseAdmin.from("tenant_subscriptions").select("tenant_id,plan_id,status,starts_at,modules"),
      supabaseAdmin.from("profiles").select("tenant_id").eq("is_active", true),
    ]);
    if (companies.error || demos.error || admins.error || plans.error || subscriptions.error || counts.error) throw new Error("تعذّر تحميل الشركات والطلبات");
    const ids = (admins.data ?? []).map(r => r.user_id);
    const profiles = ids.length ? await supabaseAdmin.from("profiles").select("id,tenant_id,full_name,personal_email").in("id",ids) : {data:[]};
    const employeeCounts: Record<string, number> = {};
    for (const row of counts.data ?? []) employeeCounts[row.tenant_id] = (employeeCounts[row.tenant_id] ?? 0) + 1;
    return { companies: (companies.data ?? []).filter(visibleMasterCompany), demos: demos.data ?? [], administrators: (profiles.data ?? []).map(p => ({...p,roles: (admins.data ?? []).filter(r=>r.user_id===p.id).map(r=>r.role)})), plans: plans.data ?? [], subscriptions: subscriptions.data ?? [], employeeCounts };
  });
export const assignCompanyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ tenant_id: z.string().uuid(), plan_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: plan, error: planError } = await supabaseAdmin.from("subscription_plans").select("id,max_employees").eq("id", data.plan_id).single();
    if (planError || !plan) throw new Error("الباقة غير موجودة");
    const { count } = await supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenant_id).eq("is_active", true);
    if ((count ?? 0) > plan.max_employees) throw new Error(`عدد موظفي الشركة (${count}) يتجاوز حد الباقة (${plan.max_employees})`);
    const { error } = await supabaseAdmin.from("tenant_subscriptions").upsert({ tenant_id: data.tenant_id, plan_id: data.plan_id, status: "active" }, { onConflict: "tenant_id" });
    if (error) throw new Error("تعذّر ربط الباقة بالشركة");
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: data.tenant_id, actor_id: context.userId, table_name: "tenant_subscriptions", row_id: data.tenant_id, action: "assign_plan", new_data: { plan_id: data.plan_id } });
    return { ok: true };
  });
/** System admin only: switch optional business modules on or off for one company. */
export const setCompanyModules = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    tenant_id: z.string().uuid(),
    modules: z.array(z.enum(ALL_MODULES as [ModuleKey, ...ModuleKey[]])).max(ALL_MODULES.length),
  }).parse(input))
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub, error: subError } = await supabaseAdmin.from("tenant_subscriptions").select("id,modules").eq("tenant_id", data.tenant_id).maybeSingle();
    if (subError) throw new Error("تعذّر قراءة اشتراك الشركة");
    if (!sub) throw new Error("اربط الشركة بباقة أولًا ثم فعّل الموديولات");
    const modules = [...new Set(data.modules)];
    const { error } = await supabaseAdmin.from("tenant_subscriptions").update({ modules }).eq("id", sub.id);
    if (error) throw new Error("تعذّر حفظ موديولات الشركة");
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: data.tenant_id, actor_id: context.userId, table_name: "tenant_subscriptions", row_id: sub.id, action: "set_modules", old_data: { modules: sub.modules }, new_data: { modules } });
    return { modules };
  });
export const provisionCompanyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => companyAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let tenantId = data.tenant_id;
    let newTenant = false;
    let domain = "";
    if (tenantId) {
      const {data: company,error} = await supabaseAdmin.from("tenants").select("id,name,email_domain").eq("id",tenantId).single();
      if (error || !company) throw new Error("الشركة غير موجودة");
      domain = company.email_domain || await automaticCompanyDomain(supabaseAdmin, company.name, null, tenantId);
      if (!company.email_domain) await supabaseAdmin.from("tenants").update({ email_domain: domain }).eq("id", tenantId);
    } else {
      domain = await automaticCompanyDomain(supabaseAdmin, data.company_name);
      const {data: company,error} = await supabaseAdmin.from("tenants").insert({name:data.company_name,email_domain:domain}).select("id").single();
      if (error || !company) throw new Error("تعذّر إنشاء الشركة");
      tenantId = company.id;
      newTenant = true;
    }
    let createdUser: { id: string } | null = null;
    let email = "";
    for (const provisionEmail of administratorEmails(data.email, domain)) {
      const provisionId = crypto.randomUUID();
      const {error: permitError} = await supabaseAdmin.from("account_provisioning").insert({email:provisionEmail,user_id:provisionId,tenant_id:tenantId,provisioned_by:context.userId});
      if (permitError) continue;
      const {data: created,error} = await supabaseAdmin.auth.admin.createUser({
        id:provisionId,email:provisionEmail,password:data.password,email_confirm:true,
        app_metadata:{tenant_id:tenantId,provisioned_by:context.userId,must_change_password:true},user_metadata:{full_name:data.full_name},
      });
      if (!error && created.user) { createdUser = created.user; email = provisionEmail; break; }
      await supabaseAdmin.from("account_provisioning").delete().eq("email",provisionEmail).eq("user_id",provisionId);
    }
    if (!createdUser) {
      if (newTenant) await supabaseAdmin.from("tenants").delete().eq("id",tenantId);
      throw new Error("تعذّر إنشاء حساب المسؤول؛ جرّب بريدًا آخر أو راجع النطاق.");
    }
    const userId = createdUser.id;
    const [profile, role] = await Promise.all([
      supabaseAdmin.from("profiles").update({job_title:"", hr_hidden:true, personal_email:email}).eq("id",userId),
      supabaseAdmin.from("user_roles").insert({user_id:userId,role:data.role}),
    ]);
    if (profile.error || role.error) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      if (newTenant) await supabaseAdmin.from("tenants").delete().eq("id",tenantId);
      throw new Error("تعذّر تعيين المسؤول؛ لم يتم تفعيل الحساب.");
    }
    const audit = await supabaseAdmin.from("hr_audit_log").insert({tenant_id:tenantId,actor_id:context.userId,table_name:"tenants",row_id:tenantId,action:"provision_company_account",new_data:{user_id:userId,role:data.role,email,domain}});
    if (audit.error) throw new Error("تم إنشاء الحساب لكن تعذّر تسجيل التدقيق؛ راجع قائمة الشركات قبل إعادة المحاولة.");
    return {tenant_id:tenantId,user_id:userId,email,domain};
  });
/** Platform owner wizard: build a customer company (details, plan, modules, screen ceiling, administrator) in one step, undoing everything on failure. */
export const buildCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => buildCompanySchema.parse(input))
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId);
    const modules = data.modules.filter((m): m is ModuleKey => (ALL_MODULES as readonly string[]).includes(m));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: plan } = await supabaseAdmin.from("subscription_plans").select("id,max_employees").eq("id", data.plan_id).single();
    if (!plan) throw new Error("الباقة غير موجودة");
    const domain = await automaticCompanyDomain(supabaseAdmin, data.company_name, data.email_domain);
    const { data: company, error } = await supabaseAdmin.from("tenants").insert({
      name: data.company_name, email_domain: domain, commercial_register: data.commercial_register || null,
      tax_id: data.tax_id || null, address: data.address || null, phone: data.phone || null, activity: data.activity || null,
    }).select("id").single();
    if (error || !company) throw new Error("تعذّر إنشاء الشركة");
    const tenantId = company.id;
    const undo = async (userId?: string) => {
      if (userId) await supabaseAdmin.auth.admin.deleteUser(userId);
      await supabaseAdmin.from("account_provisioning").delete().eq("tenant_id", tenantId);
      await supabaseAdmin.from("hr_company_screens").delete().eq("tenant_id", tenantId);
      await supabaseAdmin.from("tenant_subscriptions").delete().eq("tenant_id", tenantId);
      await supabaseAdmin.from("tenants").delete().eq("id", tenantId);
    };
    const sub = await supabaseAdmin.from("tenant_subscriptions").insert({ tenant_id: tenantId, plan_id: plan.id, status: "active", modules });
    if (sub.error) { await undo(); throw new Error("تعذّر تفعيل الباقة"); }
    if (data.blocked.length) {
      const screens = await context.supabase.rpc("save_company_screens", { _tenant: tenantId, _blocked: data.blocked });
      if (screens.error) { await undo(); throw new Error("تعذّر حفظ الشاشات المتاحة"); }
    }
    let createdUser: { id: string } | null = null;
    let email = "";
    for (const candidate of administratorEmails(data.email, domain)) {
      const provisionId = crypto.randomUUID();
      const permit = await supabaseAdmin.from("account_provisioning").insert({ email: candidate, user_id: provisionId, tenant_id: tenantId, provisioned_by: context.userId });
      if (permit.error) continue;
      const created = await supabaseAdmin.auth.admin.createUser({
        id: provisionId, email: candidate, password: data.password, email_confirm: true,
        app_metadata: { tenant_id: tenantId, provisioned_by: context.userId, must_change_password: true }, user_metadata: { full_name: data.full_name },
      });
      if (!created.error && created.data.user) { createdUser = created.data.user; email = candidate; break; }
      await supabaseAdmin.from("account_provisioning").delete().eq("email", candidate).eq("user_id", provisionId);
    }
    if (!createdUser) { await undo(); throw new Error("تعذّر إنشاء حساب المسؤول؛ جرّب بريدًا آخر أو راجع النطاق."); }
    const userId = createdUser.id;
    const [profile, role] = await Promise.all([
      supabaseAdmin.from("profiles").update({ job_title: "", hr_hidden: true, personal_email: email }).eq("id", userId),
      supabaseAdmin.from("user_roles").insert({ user_id: userId, role: data.role }),
    ]);
    if (profile.error || role.error) { await undo(userId); throw new Error("تعذّر تعيين المسؤول؛ لم تُنشأ الشركة."); }
    await supabaseAdmin.from("hr_audit_log").insert({ tenant_id: tenantId, actor_id: context.userId, table_name: "tenants", row_id: tenantId, action: "build_company", new_data: { plan_id: plan.id, modules, blocked: data.blocked, admin: userId, role: data.role, email, domain } });
    return { tenant_id: tenantId, admin_id: userId, email, domain, max_employees: plan.max_employees };
  });

export const platformRadar = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { buildRadar } = await import("./platform-radar");
    const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
    const [companies, subs, people, punches, admins] = await Promise.all([
      supabaseAdmin.from("tenants").select("id,name,suspended_at,created_at").eq("is_platform", false),
      supabaseAdmin.from("tenant_subscriptions").select("tenant_id,status,starts_at"),
      supabaseAdmin.from("profiles").select("tenant_id").eq("is_active", true).eq("hr_hidden", false),
      supabaseAdmin.from("hr_attendance").select("tenant_id").eq("date", today).not("check_in_at", "is", null),
      supabaseAdmin.from("user_roles").select("user_id").in("role", ["company_admin", "hr_manager"]),
    ]);
    if (companies.error || subs.error || people.error || punches.error || admins.error) throw new Error("تعذّر تحميل رادار المنصة");
    const count = (rows: { tenant_id: string }[]) => rows.reduce<Record<string, number>>((a, r) => { a[r.tenant_id] = (a[r.tenant_id] ?? 0) + 1; return a; }, {});
    const adminIds = (admins.data ?? []).map((r) => r.user_id);
    const adminProfiles = adminIds.length ? await supabaseAdmin.from("profiles").select("tenant_id").in("id", adminIds) : { data: [] };
    const rows = buildRadar((companies.data ?? []).filter(visibleMasterCompany), subs.data ?? [], count(people.data ?? []), count(punches.data ?? []), count((adminProfiles.data ?? []) as { tenant_id: string }[]), today);
    return { today, rows };
  });
