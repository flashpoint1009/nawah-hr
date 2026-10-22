import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalizePolicy } from "@/lib/company-policy";

/** The signed-in company's attendance / penalty / leave / salary rules (defaults when never saved). */
export function useCompanyPolicy() {
  const q = useQuery({
    queryKey: ["payroll_settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("payroll_settings").select("*").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return { ...q, policy: normalizePolicy(q.data), saved: !!q.data };
}
