import { useCallback, useMemo } from "react";
import { useCompanyPolicy } from "@/hooks/use-company-policy";
import { usePayPlans } from "@/hooks/use-hr-data";
import { effectivePolicy } from "@/lib/plan-policy";

/** Each employee's effective rules: company settings + the rules inside their pay plan. */
export function usePolicyFor() {
  const { policy, isLoading } = useCompanyPolicy();
  const { data: plans } = usePayPlans();
  const byId = useMemo(() => new Map((plans ?? []).map((p) => [p.id, p])), [plans]);
  const policyFor = useCallback(
    (emp: { pay_plan_id?: string | null } | null | undefined) => effectivePolicy(policy, emp?.pay_plan_id ? byId.get(emp.pay_plan_id) : null),
    [policy, byId],
  );
  return { company: policy, policyFor, isLoading };
}
