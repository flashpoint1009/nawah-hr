import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMe } from "./use-me";
import { loadCompanySetup } from "@/lib/company-setup.functions";
import { setupCanEdit } from "@/lib/company-setup";
import { screenAllowed } from "@/lib/screen-access";

export function useCompanySetup() {
  const { data: me } = useMe();
  const load = useServerFn(loadCompanySetup);
  return useQuery({ queryKey: ["company-setup", me?.user.id, me?.tenantId], queryFn: () => load(), enabled: !!me && setupCanEdit(me.roles, me.isMaster) && screenAllowed("/settings", me, me.screens), staleTime: 30_000 });
}