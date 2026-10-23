import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = "admin" | "company_admin" | "hr_manager" | "hr_clerk" | "manager" | "employee" | "delivery_manager" | "courier";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles_access").select("*").eq("id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      ]);
      const r = (roles ?? []).map((x) => x.role as AppRole);
      return {
        user: u.user,
        profile: profile as Database["public"]["Tables"]["profiles"]["Row"] | null,
        roles: r,
        isHr: r.some((x) => x === "admin" || x === "company_admin" || x === "hr_manager" || x === "hr_clerk"),
        // Mirrors public.is_dispatcher / public.is_courier in the database.
        isDispatcher: r.some((x) => x === "admin" || x === "company_admin" || x === "delivery_manager"),
        isCourier: r.includes("courier"),
      };
    },
  });
}
