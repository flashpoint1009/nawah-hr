import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { useDepartments, useSites } from "@/hooks/use-hr-data";
import { effectivePolicy, resolveWorkPolicyId } from "@/lib/work-policy";

export function useWorkPolicies() {
  return useQuery({
    queryKey: ["hr_work_policies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_work_policies").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
}

/** Returns a function giving each employee's effective rules (company settings + their work policy). */
export function usePolicyFor() {
  const { policy, isLoading } = useCompanyPolicy();
  const { data: rows } = useWorkPolicies();
  const { data: depts } = useDepartments();
  const { data: sites } = useSites();
  const byId = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r])), [rows]);
  const policyIdFor = useCallback(
    (emp: { work_policy_id?: string | null; department_id?: string | null; site_id?: string | null } | null | undefined) =>
      resolveWorkPolicyId(emp, depts ?? [], sites ?? []),
    [depts, sites],
  );
  const policyFor = useCallback(
    (emp: Parameters<typeof policyIdFor>[0]) => {
      const id = policyIdFor(emp);
      return effectivePolicy(policy, id ? byId.get(id) : null);
    },
    [policy, byId, policyIdFor],
  );
  return { company: policy, policyFor, policyIdFor, policies: rows ?? [], isLoading };
}
