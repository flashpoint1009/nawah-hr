import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useCompanySetup } from "@/hooks/use-company-setup";
import { Button } from "@/components/ui/button";
import { Building2 } from "lucide-react";

export function CompanySetupPrompt() {
  const setup = useCompanySetup();
  const path = useRouterState({ select: s => s.location.pathname });
  const navigate = useNavigate();
  useEffect(() => {
    if (setup.data && ["new", "draft"].includes(setup.data.status) && path !== "/settings") void navigate({ to: "/settings", search: { tab: "setup" }, replace: true });
  }, [setup.data, path, navigate]);
  if (setup.data?.status !== "skipped" || path === "/settings") return null;
  return <div className="mb-5 flex flex-wrap items-center gap-3 border-b pb-4 text-sm"><Building2 className="h-5 w-5 text-primary" /><span>تهيئة {setup.data.draft.company.name} لم تكتمل</span><Button variant="outline" size="sm" onClick={() => navigate({ to: "/settings", search: { tab: "setup" } })}>استكمال التهيئة</Button></div>;
}