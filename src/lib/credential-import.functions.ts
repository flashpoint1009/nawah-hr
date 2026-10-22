import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { credentialBatchSchema, canImportCredentials, canUpdateCredentials } from "./credential-import";

export const importCredentials = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(input => credentialBatchSchema.parse(input))
  .handler(async ({data,context}) => {
    const {data: roles,error: roleError} = await context.supabase.from("user_roles").select("role").eq("user_id",context.userId);
    const actorRoles = (roles ?? []).map(r => r.role);
    if (roleError || !canImportCredentials(actorRoles)) throw new Error("مدير النظام أو مدير الشركة فقط يمكنه استيراد بيانات الدخول");
    const {data: actor,error: actorError} = await context.supabase.from("profiles").select("tenant_id").eq("id",context.userId).single();
    if (actorError || !actor) throw new Error("تعذّر تحديد الشركة");
    const {supabaseAdmin} = await import("@/integrations/supabase/client.server");
    const results: {code:string; ok:boolean; message:string}[] = [];
    for (const row of data) {
      const {data: profiles,error} = await context.supabase.from("profiles").select("id,tenant_id").eq("tenant_id",actor.tenant_id).eq("employee_code",row.code);
      if (error || profiles?.length !== 1) { results.push({code:row.code,ok:false,message:"كود غير موجود أو غير فريد في شركتك"}); continue; }
      const target = profiles[0];
      if (!target) continue;
      const {data: targetRoles,error: targetRoleError} = await context.supabase.from("user_roles").select("role").eq("user_id",target.id);
      if (targetRoleError || !canUpdateCredentials(context.userId,target.id,actorRoles,(targetRoles ?? []).map(r=>r.role),actor.tenant_id,target.tenant_id)) {
        results.push({code:row.code,ok:false,message:"غير مسموح بتعديل هذا الحساب"}); continue;
      }
      const {error: updateError} = await supabaseAdmin.auth.admin.updateUserById(target.id,{email:row.email,password:row.password,email_confirm:true});
      if (updateError) { results.push({code:row.code,ok:false,message:"تعذّر تحديث الحساب؛ تحقق من عدم استخدام البريد لحساب آخر ومن قوة كلمة المرور"}); continue; }
      const {error: profileError} = await supabaseAdmin.from("profiles").update({personal_email:row.email}).eq("id",target.id).eq("tenant_id",actor.tenant_id);
      const {error: auditError} = await supabaseAdmin.from("hr_audit_log").insert({table_name:"profiles",tenant_id:actor.tenant_id,row_id:target.id,action:"import_login_credentials",actor_id:context.userId,new_data:{email:row.email,password_changed:true}});
      results.push({code:row.code,ok:true,message:profileError || auditError ? "تم تحديث الدخول؛ تعذّر تحديث بيانات الملف أو سجل التدقيق" : "تم تحديث بيانات الدخول"});
    }
    return results;
  });