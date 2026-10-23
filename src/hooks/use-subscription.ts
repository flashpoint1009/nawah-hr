import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ALL_ENTITLEMENTS, type Entitlement } from "@/lib/subscription-rules";
export function useSubscription() {
  const query = useQuery({
    queryKey: ["subscription"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("current_subscription");
      if (error) throw error;
      if (!data || typeof data !== "object" || Array.isArray(data)) return null;
      const features = Array.isArray(data['features']) ? data['features'].filter((f): f is Entitlement => typeof f === "string" && ALL_ENTITLEMENTS.includes(f as Entitlement)) : [];
      return { name: String(data['name']), limit: Number(data['limit']), features };
    },
  });
  return { ...query, has: (feature: Entitlement) => query.data?.features.includes(feature) === true };
}