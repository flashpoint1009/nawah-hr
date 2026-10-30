import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { validateMenu, type MenuSection } from "./menu-layout";

export const saveMenuLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string | null; sections: MenuSection[] | null }) => z.object({ userId: z.string().uuid().nullable(), sections: z.array(z.object({ id: z.string().min(1).max(80), title: z.string().trim().min(1).max(60), items: z.array(z.string()).max(30) })).max(30).nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.sections && !validateMenu(data.sections)) throw new Error("راجع أسماء القوائم وتكرار الشاشات");
    const result = await context.supabase.rpc("save_menu_layout", { _user: data.userId as never, _sections: data.sections as unknown as Json });
    if (result.error) throw new Error("تعذر حفظ القوائم؛ متاح لماستر داخل الشركة المختارة فقط");
    return { ok: true };
  });