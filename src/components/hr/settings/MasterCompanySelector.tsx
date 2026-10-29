import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listCompaniesAndDemos } from "@/lib/saas.functions";
import { useMe } from "@/hooks/use-me";
import { useServerFn } from "@tanstack/react-start";
import { switchMasterCompany } from "@/lib/master-governance.functions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
export function MasterCompanySelector() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const switchCompany = useServerFn(switchMasterCompany);
  const companies = useQuery({ queryKey: ["master-companies"], queryFn: () => listCompaniesAndDemos(), enabled: me?.isMaster === true });
  const change = useMutation({ mutationFn: async (tenantId: string) => {
    if (!me?.isMaster) throw new Error("متاح لحساب master فقط");
    await switchCompany({ data: { tenantId } });
  }, onSuccess: async () => { qc.removeQueries({ predicate: (q) => !["me", "master-companies"].includes(String(q.queryKey[0])) }); await qc.invalidateQueries(); }, onError: () => toast.error("تعذر اختيار الشركة") });
  if (!me?.isMaster) return null;
  return <div className="flex min-w-0 flex-wrap items-center gap-2"><span className="hidden text-xs font-semibold text-primary sm:inline">المشرف العام — Master</span><Select value={me.tenantId ?? ""} onValueChange={(v) => change.mutate(v)} disabled={change.isPending || companies.isPending}><SelectTrigger className="w-40 sm:w-52" aria-label="الشركة التي تديرها"><SelectValue placeholder="اختر الشركة" /></SelectTrigger><SelectContent>{companies.data?.companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>;
}