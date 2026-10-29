import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listCompaniesAndDemos } from "@/lib/saas.functions";
import { useMe } from "@/hooks/use-me";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
export function MasterCompanySelector() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const companies = useQuery({ queryKey: ["master-companies"], queryFn: () => listCompaniesAndDemos(), enabled: me?.isMaster === true });
  const change = useMutation({ mutationFn: async (tenantId: string) => {
    if (!me?.isMaster) throw new Error("متاح لحساب master فقط");
    const { error } = await supabase.from("hr_master_scope").upsert({ user_id: me.user.id, tenant_id: tenantId });
    if (error) throw error;
  }, onSuccess: async () => { qc.removeQueries({ predicate: (q) => !["me", "master-companies"].includes(String(q.queryKey[0])) }); await qc.invalidateQueries(); }, onError: () => toast.error("تعذر اختيار الشركة") });
  if (!me?.isMaster) return null;
  return <div className="mb-5 flex flex-wrap items-center gap-3 border-b pb-4"><span className="text-sm font-semibold">الشركة التي تديرها</span><Select value={me.tenantId ?? ""} onValueChange={(v) => change.mutate(v)} disabled={change.isPending || companies.isPending}><SelectTrigger className="w-64" aria-label="الشركة التي تديرها"><SelectValue placeholder="اختر الشركة" /></SelectTrigger><SelectContent>{companies.data?.companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>;
}