import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageRole, canRevokeSelf, isAssignableRole } from "@/lib/role-rules";

const PAY_UNLOCK_HOURS = 8;

async function rolesOf(supabase: { from: (t: "user_roles") => any }, userId: string): Promise<string[]> {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  return ((data ?? []) as { role: string }[]).map((r) => r.role);
}
const HR_ROLES = ["admin", "developer", "company_admin", "hr", "hr_manager", "hr_clerk"];

/** Salary-view PIN is checked on the server, never shipped to the browser. */
export const verifyPayPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { pin: string }) => ({ pin: String(d.pin ?? "").slice(0, 12) }))
  .handler(async ({ data, context }) => {
    const roles = await rolesOf(context.supabase, context.userId);
    const allowed = roles.some((r) => HR_ROLES.includes(r) || r === "manager");
    if (!allowed || data.pin !== "1001") return { ok: false as const };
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

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin.from("profiles").select("id", { count: "exact", head: true });
    const code = `F${String((count ?? 0) + 1).padStart(5, "0")}`;

    const email = factory ? `emp${code.toLowerCase()}@staff.company.invalid` : data.email?.trim();
    if (!email) throw new Error("البريد الإلكتروني مطلوب");
    const password = factory || !data.password ? crypto.randomUUID() + "Aa1!" : data.password;

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error || !created.user) throw new Error(error?.message ?? "تعذّر إنشاء الحساب");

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
    if (!factory) {
      patch["base_salary"] = Number(data.base_salary ?? 0);
      patch["non_taxable_salary"] = Number(data.non_taxable_salary ?? 0);
      patch["insurance_wage"] = Number(data.insurance_wage ?? 0);
      patch["manager_id"] = data.manager_id || null;
    }
    const { error: upErr } = await supabaseAdmin.from("profiles").update(patch as never).eq("id", created.user.id);
    if (upErr) throw new Error(upErr.message);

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
    return { id: created.user.id, employee_code: code, pending: factory };
  });
