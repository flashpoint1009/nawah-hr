import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { newPasswordSchema } from "./onboarding";

/** Sets the caller's own new password and clears the first-login flag. */
export const completeFirstPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => newPasswordSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (current.error || !current.data.user) throw new Error("تعذّر تحميل الحساب");
    const app = { ...(current.data.user.app_metadata ?? {}), must_change_password: false };
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { password: data.password, app_metadata: app });
    if (error) throw new Error("تعذّر حفظ كلمة المرور؛ اختر كلمة أقوى.");
    return { ok: true };
  });
