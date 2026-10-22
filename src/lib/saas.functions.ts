import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canProvisionCompany, companyAccountSchema, demoSchema, validCallback } from "./saas-rules";

export const cleanupVerification = createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  await authorize(context.supabase,context.userId);
  const {supabaseAdmin} = await import("@/integrations/supabase/client.server");
  const {error} = await supabaseAdmin.auth.admin.deleteUser("085a02bd-0a69-409e-8f97-884856b80c49");
  if(error) throw new Error("Cleanup failed");
  await supabaseAdmin.from("hr_audit_log").delete().eq("tenant_id","28c16658-439e-4fd1-850f-9288cf698bf7");
  await supabaseAdmin.from("tenants").delete().eq("id","28c16658-439e-4fd1-850f-9288cf698bf7");
  await supabaseAdmin.from("demo_requests").delete().eq("company_name","شركة اختبار نواة المؤقتة").eq("phone","01099988776");
  return {ok:true};
});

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
    return { id };
  });

async function authorize(client: { from: (table: "user_roles") => any }, id: string) {
  const { data, error } = await client.from("user_roles").select("role").eq("user_id", id);
  if (error || !canProvisionCompany((data ?? []).map((r: {role: string}) => r.role))) throw new Error("متاح لمدير النظام فقط");
}
export const listCompaniesAndDemos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [companies, demos, admins] = await Promise.all([
      supabaseAdmin.from("tenants").select("*").order("created_at", {ascending:false}),
      supabaseAdmin.from("demo_requests").select("*").order("created_at", {ascending:false}).limit(200),
      supabaseAdmin.from("user_roles").select("user_id,role").in("role",["company_admin","hr_manager"]),
    ]);
    if (companies.error || demos.error || admins.error) throw new Error("تعذّر تحميل الشركات والطلبات");
    const ids = (admins.data ?? []).map(r => r.user_id);
    const profiles = ids.length ? await supabaseAdmin.from("profiles").select("id,tenant_id,full_name,personal_email").in("id",ids) : {data:[]};
    return { companies: companies.data ?? [], demos: demos.data ?? [], administrators: (profiles.data ?? []).map(p => ({...p,roles: (admins.data ?? []).filter(r=>r.user_id===p.id).map(r=>r.role)})) };
  });
export const provisionCompanyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => companyAccountSchema.parse(input))
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let tenantId = data.tenant_id;
    let newTenant = false;
    if (tenantId) {
      const {data: company,error} = await supabaseAdmin.from("tenants").select("id").eq("id",tenantId).single();
      if (error || !company) throw new Error("الشركة غير موجودة");
    } else {
      const {data: company,error} = await supabaseAdmin.from("tenants").insert({name:data.company_name}).select("id").single();
      if (error || !company) throw new Error("تعذّر إنشاء الشركة");
      tenantId = company.id;
      newTenant = true;
    }
    const provisionId = crypto.randomUUID();
    const provisionEmail = data.email.toLowerCase();
    const {error: permitError} = await supabaseAdmin.from("account_provisioning").insert({email:provisionEmail,user_id:provisionId,tenant_id:tenantId,provisioned_by:context.userId});
    if (permitError) {
      if (newTenant) await supabaseAdmin.from("tenants").delete().eq("id",tenantId);
      throw new Error("تعذّر اعتماد إنشاء الحساب");
    }
    const {data: created,error} = await supabaseAdmin.auth.admin.createUser({
      id:provisionId,email:provisionEmail,password:data.password,email_confirm:true,
      app_metadata:{tenant_id:tenantId,provisioned_by:context.userId},user_metadata:{full_name:data.full_name},
    });
    if (error || !created.user) {
      await supabaseAdmin.from("account_provisioning").delete().eq("email",provisionEmail).eq("user_id",provisionId);
      if (newTenant) await supabaseAdmin.from("tenants").delete().eq("id",tenantId);
      throw new Error("تعذّر إنشاء حساب المسؤول؛ قد يكون البريد مستخدمًا بالفعل.");
    }
    const userId = created.user.id;
    const [profile, role] = await Promise.all([
      supabaseAdmin.from("profiles").update({job_title:data.role === "company_admin" ? "مدير الشركة" : "مدير الموارد البشرية"}).eq("id",userId),
      supabaseAdmin.from("user_roles").insert({user_id:userId,role:data.role}),
    ]);
    if (profile.error || role.error) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      if (newTenant) await supabaseAdmin.from("tenants").delete().eq("id",tenantId);
      throw new Error("تعذّر تعيين المسؤول؛ لم يتم تفعيل الحساب.");
    }
    const audit = await supabaseAdmin.from("hr_audit_log").insert({tenant_id:tenantId,actor_id:context.userId,table_name:"tenants",row_id:tenantId,action:"provision_company_account",new_data:{user_id:userId,role:data.role}});
    if (audit.error) throw new Error("تم إنشاء الحساب لكن تعذّر تسجيل التدقيق؛ راجع قائمة الشركات قبل إعادة المحاولة.");
    return {tenant_id:tenantId,user_id:userId};
  });