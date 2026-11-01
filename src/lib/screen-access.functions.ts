import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { SCREEN_CHOICES } from "./screen-access";

export const saveStaffScreens = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { userId: string; screens: string[] | null }) => z.object({ userId: z.string().uuid(), screens: z.array(z.string()).max(100).nullable() }).parse(data))
  .handler(async ({ data, context }) => {
    if (data.screens?.some((key) => !SCREEN_CHOICES.some((c) => c.key === key))) throw new Error("شاشة غير معروفة");
    const result = await context.supabase.rpc("save_staff_screen_access", { _user_id: data.userId, _screens: data.screens as never });
    if (result.error) throw new Error(result.error.message);
    return { ok: true };
  });

/** Master-only: screens switched off for a whole company (the ceiling HR distributes within). */
export const saveCompanyScreens = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { tenantId: string; blocked: string[] }) => z.object({ tenantId: z.string().uuid(), blocked: z.array(z.string()).max(150) }).parse(data))
  .handler(async ({ data, context }) => {
    if (data.blocked.some((key) => !SCREEN_CHOICES.some((c) => c.key === key))) throw new Error("شاشة غير معروفة");
    const result = await context.supabase.rpc("save_company_screens", { _tenant: data.tenantId, _blocked: data.blocked });
    if (result.error) throw new Error(result.error.message);
    return { ok: true };
  });
