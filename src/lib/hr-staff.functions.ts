import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageRole, canRevokeSelf, isAssignableRole, DELIVERY_ROLES } from "@/lib/role-rules";
import { sameCompany, seatsAvailable } from "@/lib/saas-rules";
import { z } from "zod";
import { loginEmail, uniqueLoginEmail } from "@/lib/login-email";

async function companyDomain(admin: any, tenantId: string): Promise<string> {
  const { data } = await admin.from("tenants").select("email_domain").eq("id", tenantId).single();
  return (data?.email_domain as string | null) || "staff.company.invalid";
}

const PAY_UNLOCK_HOURS = 8;

async function rolesOf(supabase: { from: (t: "user_roles") => any }, userId: string): Promise<string[]> {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  return ((data ?? []) as { role: string }[]).map((r) => r.role);
}
const HR_ROLES = ["admin", "developer", "company_admin", "hr", "hr_manager", "hr_clerk"];

async function staffScope(client: { from: (table: "profiles") => any; rpc: (name: "current_tenant_id") => any }, actorId: string, targetId: string) {
  const [scope, target] = await Promise.all([
    client.rpc("current_tenant_id"),
    client.from("profiles").select("tenant_id").eq("id",targetId).single(),
  ]);
  if (scope.error || target.error || !scope.data || !target.data || !sameCompany(scope.data,target.data.tenant_id)) throw new Error("الموظف خارج نطاق شركتك");
  return scope.data as string;
}

/** Salary-view PIN is checked on the server, never shipped to the browser. */
export const verifyPayPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { pin: string }) => ({ pin: String(d.pin ?? "").slice(0, 12) }))
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    const allowed = roles.some((r) => HR_ROLES.includes(r) || r === "manager");
    const { data: feature } = await context.supabase.rpc("tenant_has_feature", { _tenant: (await context.supabase.from("profiles").select("tenant_id").eq("id", context.userId).single()).data?.tenant_id ?? "00000000-0000-0000-0000-000000000000", _feature: "payroll" });
    if (!allowed || !feature || data.pin !== "1001") return { ok: false as const };
    return { ok: true as const, expiresAt: Date.now() + PAY_UNLOCK_HOURS * 3600_000 };
  });

type NewEmployee = {
  mode: "factory" | "full";
  full_name: string;
  job_title: string;
  hire_date: string;
  national_id?: string;
  phone?: string;
  department_id?: string;
  site_id?: string;
  shift_id?: string;
  email?: string;
  password?: string;
  base_salary?: number;
  non_taxable_salary?: number;
  insurance_wage?: number;
  manager_id?: string;
};

export const createEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: NewEmployee) => {
    if (!d.full_name?.trim() || !d.job_title?.trim() || !d.hire_date) throw new Error("الاسم والوظيفة وتاريخ التعيين مطلوبة");
    return d;
  })
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    const isHr = roles.some((r) => HR_ROLES.includes(r));
    const isClerk = roles.includes("factory_clerk");
    if (!isHr && !isClerk) throw new Error("غير مصرح");
    // Clerks are always forced into pay-free mode regardless of what the client sends.
    const factory = !isHr || data.mode === "factory";

    const { data: me } = await context.supabase.from("profiles").select("tenant_id").eq("id", context.userId).single();
    if (!me) throw new Error("لا يوجد ملف للمستخدم");
    const { data: payrollAllowed } = await context.supabase.rpc("tenant_has_feature", { _tenant: me.tenant_id, _feature: "payroll" });
    if (!payrollAllowed && [data.base_salary, data.non_taxable_salary, data.insurance_wage].some(value => Number(value ?? 0) !== 0)) throw new Error("الرواتب غير مشمولة في باقة الشركة");
    for (const [table, id] of [["hr_departments", data.department_id], ["hr_sites", data.site_id], ["hr_shifts", data.shift_id], ["profiles", data.manager_id]] as const) {
      if (!id) continue;
      const {data: ref,error} = await context.supabase.from(table).select("tenant_id").eq("id",id).single();
      if (error || !ref || ref.tenant_id !== me.tenant_id) throw new Error("القسم أو الفرع أو المدير خارج نطاق الشركة");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin.from("profiles").select("id", { count: "exact", head: true });
    const code = `F${String((count ?? 0) + 1).padStart(5, "0")}`;

    const domain = await companyDomain(supabaseAdmin, me.tenant_id);
    const generated = factory || !data.email?.trim();
    const base = (generated ? loginEmail(data.full_name, code, domain) : data.email!.trim()).toLowerCase();
    if (!base) throw new Error("البريد الإلكتروني مطلوب");
    // Generated addresses get the employee code appended when the plain one is taken (same-name employees).
    const attempts = generated ? [...new Set([base, uniqueLoginEmail(data.full_name, code, domain, new Set([base])).toLowerCase()])] : [base];
    const password = factory || !data.password ? crypto.randomUUID() + "Aa1!" : data.password;
    let created: { user: { id: string } | null } | null = null;
    let email = base;
    for (const provisionEmail of attempts) {
      const provisionId = crypto.randomUUID();
      const {error: permitError} = await supabaseAdmin.from("account_provisioning").insert({email:provisionEmail,user_id:provisionId,tenant_id:me.tenant_id,provisioned_by:context.userId});
      if (permitError) throw new Error("تعذّر اعتماد إنشاء الموظف");
      const res = await supabaseAdmin.auth.admin.createUser({
        id:provisionId,
        email:provisionEmail,
        password,
        email_confirm: true,
        app_metadata: { tenant_id: me.tenant_id, provisioned_by: context.userId },
        user_metadata: { full_name: data.full_name },
      });
      if (!res.error && res.data.user) { created = res.data; email = provisionEmail; break; }
      await supabaseAdmin.from("account_provisioning").delete().eq("email",provisionEmail).eq("user_id",provisionId);
    }
    if (!created?.user) throw new Error("تعذّر إنشاء الحساب");

    const patch: Record<string, unknown> = {
      tenant_id: me.tenant_id,
      employee_code: code,
      full_name: data.full_name.trim(),
      job_title: data.job_title.trim(),
      hire_date: data.hire_date,
      national_id: data.national_id || null,
      phone: data.phone || null,
      department_id: data.department_id || null,
      site_id: data.site_id || null,
      shift_id: data.shift_id || null,
      personal_email: factory ? null : email,
      hr_file_pending: factory,
      is_active: !factory,
    };
    if (!factory && payrollAllowed) {
      patch["base_salary"] = Number(data.base_salary ?? 0);
      patch["non_taxable_salary"] = Number(data.non_taxable_salary ?? 0);
      patch["insurance_wage"] = Number(data.insurance_wage ?? 0);
      patch["manager_id"] = data.manager_id || null;
    }
    if (!factory) patch["manager_id"] = data.manager_id || null;
    const { error: upErr } = await supabaseAdmin.from("profiles").update(patch as never).eq("id", created.user.id);
    if (upErr) { await supabaseAdmin.auth.admin.deleteUser(created.user.id); throw new Error(upErr.message); }

    if (factory) {
      await supabaseAdmin.from("hr_notifications").insert({
        tenant_id: me.tenant_id,
        audience: "hr",
        kind: "hr_file_pending",
        title: `ملف موظف جديد بانتظار الاستكمال: ${data.full_name}`,
        body: "أكمل الأجر والتأمينات وحدد المدير المباشر لتفعيل الموظف.",
        ref_user_id: created.user.id,
      });
    }
    return { id: created.user.id, employee_code: code, pending: factory, email };
  });

export type ImportedEmployee = {
  code: string; name: string; phone?: string; nationalId?: string; hireDate?: string;
  jobTitle?: string; department?: string; site?: string; shift?: string; email?: string;
  base?: number; nonTaxable?: number; insuranceWage?: number; insuranceNumber?: string; bankAccount?: string;
};

/** HR-only bulk employee import (company setup wizard). Batches of up to 20 rows per call; each row gets its own provisioning permit, and failures never block the rest. */
export const importEmployees = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { rows: ImportedEmployee[] }) => {
    if (!Array.isArray(d.rows) || !d.rows.length || d.rows.length > 20) throw new Error("دفعة غير صالحة (١ إلى ٢٠ موظفًا)");
    return d;
  })
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    if (!roles.some((r) => HR_ROLES.includes(r))) throw new Error("غير مصرح");
    const { data: me } = await context.supabase.from("profiles").select("tenant_id").eq("id", context.userId).single();
    if (!me) throw new Error("لا يوجد ملف للمستخدم");
    const { data: payrollAllowed } = await context.supabase.rpc("tenant_has_feature", { _tenant: me.tenant_id, _feature: "payroll" });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return importInto(supabaseAdmin, me.tenant_id, context.userId, data.rows, !!payrollAllowed);
  });

/** Platform owner: load employees into a company being built for a customer, within its plan seat limit. */
export const masterImportEmployees = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenant_id: string; rows: ImportedEmployee[] }) => {
    if (!z.string().uuid().safeParse(d.tenant_id).success) throw new Error("شركة غير صالحة");
    if (!Array.isArray(d.rows) || !d.rows.length || d.rows.length > 20) throw new Error("دفعة غير صالحة (١ إلى ٢٠ موظفًا)");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { data: master } = await context.supabase.rpc("is_master", { _user: context.userId });
    if (master !== true) throw new Error("متاح لمالك المنصة فقط");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company } = await supabaseAdmin.from("tenants").select("id,is_platform").eq("id", data.tenant_id).single();
    if (!company || company.is_platform) throw new Error("الشركة غير موجودة");
    const [{ data: limit }, { count }, { data: payrollAllowed }] = await Promise.all([
      supabaseAdmin.rpc("tenant_plan_limit", { _tenant: data.tenant_id }),
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenant_id).eq("is_active", true),
      supabaseAdmin.rpc("tenant_has_feature", { _tenant: data.tenant_id, _feature: "payroll" }),
    ]);
    if (!seatsAvailable(Number(limit ?? 0), count ?? 0, data.rows.length)) throw new Error(`عدد الموظفين يتجاوز حد الباقة (${limit})`);
    return importInto(supabaseAdmin, data.tenant_id, context.userId, data.rows, !!payrollAllowed);
  });

async function importInto(supabaseAdmin: any, tenantId: string, actorId: string, rows: ImportedEmployee[], payrollAllowed: boolean) {
    const me = { tenant_id: tenantId };
    const context = { userId: actorId };
    const data = { rows };
    const [{ data: depts }, { data: sites }, { data: shifts }, { data: existing }] = await Promise.all([
      supabaseAdmin.from("hr_departments").select("id,name").eq("tenant_id", me.tenant_id),
      supabaseAdmin.from("hr_sites").select("id,name").eq("tenant_id", me.tenant_id),
      supabaseAdmin.from("hr_shifts").select("id,name").eq("tenant_id", me.tenant_id),
      supabaseAdmin.from("profiles").select("employee_code").eq("tenant_id", me.tenant_id),
    ]);
    const byName = (list: { id: string; name: string }[] | null) => new Map((list ?? []).map((x) => [x.name.trim(), x.id]));
    const deptMap = byName(depts as never), siteMap = byName(sites as never), shiftMap = byName(shifts as never);
    const domain = await companyDomain(supabaseAdmin, me.tenant_id);
    const codes = new Set(((existing ?? []) as { employee_code: string }[]).map((p) => p.employee_code.toLowerCase()));

    const takenEmails = new Set<string>();
    const results: { code: string; ok: boolean; message: string }[] = [];
    for (const row of data.rows) {
      const code = String(row.code ?? "").trim();
      try {
        if (!code || codes.has(code.toLowerCase())) { results.push({ code, ok: false, message: "الكود مسجل مسبقًا" }); continue; }
        if (!payrollAllowed && [row.base, row.nonTaxable, row.insuranceWage].some((v) => Number(v ?? 0) !== 0)) { results.push({ code, ok: false, message: "الرواتب غير مشمولة في باقة الشركة" }); continue; }
        const departmentId = row.department ? deptMap.get(row.department.trim()) : undefined;
        const siteId = row.site ? siteMap.get(row.site.trim()) : undefined;
        const shiftId = row.shift ? shiftMap.get(row.shift.trim()) : undefined;
        if (row.department && !departmentId) { results.push({ code, ok: false, message: `قسم غير معروف: ${row.department}` }); continue; }
        if (row.site && !siteId) { results.push({ code, ok: false, message: `فرع غير معروف: ${row.site}` }); continue; }
        if (row.shift && !shiftId) { results.push({ code, ok: false, message: `وردية غير معروفة: ${row.shift}` }); continue; }

        const explicit = row.email?.trim().toLowerCase();
        const candidates = explicit ? [explicit] : [...new Set([uniqueLoginEmail(row.name, code, domain, takenEmails), uniqueLoginEmail(row.name, code, domain, new Set([loginEmail(row.name, code, domain)]))].map((e) => e.toLowerCase()))];
        let created: any = null;
        let email = "";
        for (const candidate of candidates) {
          const provisionId = crypto.randomUUID();
          const { error: permitError } = await supabaseAdmin.from("account_provisioning").insert({ email: candidate, user_id: provisionId, tenant_id: me.tenant_id, provisioned_by: context.userId });
          if (permitError) continue;
          const res = await supabaseAdmin.auth.admin.createUser({
            id: provisionId, email: candidate, password: crypto.randomUUID() + "Aa1!", email_confirm: true,
            app_metadata: { tenant_id: me.tenant_id, provisioned_by: context.userId },
            user_metadata: { full_name: row.name },
          });
          if (!res.error && res.data.user) { created = res.data; email = candidate; break; }
          await supabaseAdmin.from("account_provisioning").delete().eq("email", candidate).eq("user_id", provisionId);
        }
        if (!created) { results.push({ code, ok: false, message: "تعذّر إنشاء الحساب — البريد مستخدم" }); continue; }
        takenEmails.add(email);
        const patch: Record<string, unknown> = {
          tenant_id: me.tenant_id, employee_code: code, full_name: row.name.trim(),
          job_title: row.jobTitle?.trim() || "موظف", hire_date: row.hireDate || new Date().toISOString().slice(0, 10),
          national_id: row.nationalId || null, phone: row.phone || null,
          department_id: departmentId ?? null, site_id: siteId ?? null, shift_id: shiftId ?? null,
          personal_email: row.email?.trim() || null, hr_file_pending: false, is_active: true,
          insurance_number: row.insuranceNumber || null, bank_account: row.bankAccount || null,
        };
        if (payrollAllowed) {
          patch["base_salary"] = Number(row.base ?? 0);
          patch["non_taxable_salary"] = Number(row.nonTaxable ?? 0);
          patch["insurance_wage"] = Number(row.insuranceWage ?? 0);
        }
        const { error: upErr } = await supabaseAdmin.from("profiles").update(patch as never).eq("id", created.user.id);
        if (upErr) { await supabaseAdmin.auth.admin.deleteUser(created.user.id); results.push({ code, ok: false, message: upErr.message }); continue; }
        codes.add(code.toLowerCase());
        results.push({ code, ok: true, message: "تم الإنشاء" });
      } catch (e) {
        results.push({ code, ok: false, message: e instanceof Error ? e.message : "خطأ غير متوقع" });
      }
    }
    return results;
}

/** HR-only: list every profile with its roles and branch for the permissions screen. */
export const listStaffRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    if (!roles.some((r) => HR_ROLES.includes(r))) throw new Error("غير مصرح");
    const { data: profiles, error } = await context.supabase
      .from("profiles")
      .select("id, employee_code, full_name, job_title, site_id, is_active, manager_id")
      .order("employee_code");
    if (error) throw new Error(error.message);
    const { data: allRoles, error: rErr } = await context.supabase.from("user_roles").select("user_id, role").in("user_id", (profiles ?? []).map(p => p.id));
    if (rErr) throw new Error(rErr.message);
    const byUser = new Map<string, string[]>();
    for (const r of (allRoles ?? []) as { user_id: string; role: string }[]) {
      byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);
    }
    const { data: access, error: accessError } = await context.supabase.from("hr_screen_access").select("user_id,screens");
    if (accessError) throw new Error(accessError.message);
    return (profiles ?? []).map((p) => ({ ...p, roles: byUser.get(p.id) ?? [], canApprove: (profiles ?? []).some((e) => e.manager_id === p.id), screens: access?.find((a) => a.user_id === p.id)?.screens ?? null }));
  });

/** HR-only: grant or revoke one role. Admin role changes require an admin actor. */
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; role: string; grant: boolean }) => {
    z.object({userId:z.string().uuid(),role:z.string(),grant:z.boolean()}).parse(d);
    if (!isAssignableRole(d.role)) throw new Error("دور غير صالح");
    return {userId:d.userId,role:d.role,grant:d.grant};
  })
  .handler(async ({ data, context }) => {
    const master = await context.supabase.rpc("is_master", { _user: context.userId });
    if (master.error || !master.data) throw new Error("متاح لحساب master فقط");
    if (data.role === "admin" && data.grant && data.userId !== context.userId) throw new Error("مدير النظام حصري لحساب master");
    const actorRoles = await rolesOf(context.supabase, context.userId);
    if (!canManageRole(actorRoles, data.role)) throw new Error("غير مصرح بإدارة هذا الدور");
    const tenantId = await staffScope(context.supabase, context.userId, data.userId);
    const targetRoles = await rolesOf(context.supabase, data.userId);
    if (targetRoles.includes("admin") && !actorRoles.includes("admin")) throw new Error("مدير النظام فقط يمكنه تعديل حساب مدير النظام");
    if (!data.grant && !canRevokeSelf(context.userId, data.userId, data.role)) {
      throw new Error("لا يمكنك سحب صلاحية مدير النظام من حسابك");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.grant && (DELIVERY_ROLES as string[]).includes(data.role)) {
      const { data: enabled } = await supabaseAdmin.rpc("tenant_has_feature", { _tenant: tenantId, _feature: "courier" });
      if (enabled !== true) throw new Error("موديول التوصيل غير مفعّل لشركتك");
    }
    if (data.grant) {
      const { error } = await supabaseAdmin.from("user_roles").upsert(
        { user_id: data.userId, role: data.role } as never,
        { onConflict: "user_id,role" },
      );
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", data.role);
      if (error) throw new Error(error.message);
    }
    await supabaseAdmin.from("hr_audit_log").insert({
      table_name: "user_roles",
      tenant_id: tenantId,
      row_id: data.userId,
      action: data.grant ? "grant_role" : "revoke_role",
      actor_id: context.userId,
      new_data: { role: data.role },
    } as never);
    return { ok: true as const };
  });

/** HR-only: scope a staff member to a branch (site) or clear the scope. */
export const assignSiteScope = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; siteId: string | null }) => {
    return z.object({userId:z.string().uuid(),siteId:z.string().uuid().nullable()}).parse(d);
  })
  .handler(async ({ data, context }) => {
    const master = await context.supabase.rpc("is_master", { _user: context.userId });
    if (master.error || !master.data) throw new Error("متاح لحساب master فقط");
    const actorRoles = await rolesOf(context.supabase, context.userId);
    if (!actorRoles.some((r) => HR_ROLES.includes(r))) throw new Error("غير مصرح");
    const tenantId = await staffScope(context.supabase, context.userId, data.userId);
    const targetRoles = await rolesOf(context.supabase,data.userId);
    if (targetRoles.includes("admin") && !actorRoles.includes("admin")) throw new Error("غير مصرح بتعديل مدير النظام");
    if (data.siteId) {
      const {data: site,error} = await context.supabase.from("hr_sites").select("tenant_id").eq("id",data.siteId).single();
      if (error || !site || site.tenant_id !== tenantId) throw new Error("الفرع خارج نطاق الشركة");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ site_id: data.siteId } as never)
      .eq("id", data.userId);
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("hr_audit_log").insert({
      table_name: "profiles",
      tenant_id: tenantId,
      row_id: data.userId,
      action: "assign_site_scope",
      actor_id: context.userId,
      new_data: { site_id: data.siteId },
    } as never);
    return { ok: true as const };
  });
