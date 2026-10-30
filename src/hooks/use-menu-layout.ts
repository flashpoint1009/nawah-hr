import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "./use-me";
import { resolveMenu, type MenuSection } from "@/lib/menu-layout";

export function useMenuLayouts() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["menu-layouts", me?.tenantId, me?.user.id], enabled: !!me?.tenantId,
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!me?.tenantId) return [];
      const { data, error } = await supabase.from("hr_menu_layouts").select("user_id,sections").eq("tenant_id", me.tenantId);
      if (error) throw new Error("تعذر تحميل ترتيب القوائم");
      return (data ?? []).map(r => ({ userId: r.user_id, sections: r.sections as unknown as MenuSection[] }));
    },
  });
}
export function useMyMenu() {
  const { data: me } = useMe();
  const layouts = useMenuLayouts();
  return { ...layouts, sections: resolveMenu(layouts.data?.find(r => r.userId === me?.user.id)?.sections ?? null, layouts.data?.find(r => r.userId === null)?.sections ?? null) };
}