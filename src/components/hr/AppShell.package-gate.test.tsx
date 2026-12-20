import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state: { path: string; me: unknown; features: string[]; plan: string | null } = { path: "/payroll", me: null, features: [], plan: null };

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode } & Record<string, unknown>) => <a href={to} {...rest}>{children}</a>,
  Outlet: () => null,
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) => select({ location: { pathname: state.path } }),
}));
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ data: state.me }) }));
vi.mock("@/hooks/use-subscription", () => ({
  useSubscription: () => ({
    isPending: false,
    data: state.plan ? { name: state.plan, limit: 25, features: state.features } : null,
    has: (feature: string) => state.features.includes(feature),
  }),
}));
vi.mock("@/hooks/use-menu-layout", () => ({
  useMyMenu: () => ({ sections: [{ id: "home", title: "الرئيسية", items: ["/dashboard", "/m"] }, { id: "pay", title: "الرواتب", items: ["/payroll"] }] }),
}));
vi.mock("@/components/hr/PayLock", () => ({ PayLockProvider: ({ children }: { children: ReactNode }) => <>{children}</>, PayLockToggle: () => null }));
vi.mock("@/components/hr/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/hr/settings/MasterCompanySelector", () => ({ MasterCompanySelector: () => null }));
vi.mock("@/components/hr/BackButton", () => ({ BackButton: () => null }));
vi.mock("@/components/hr/assistant/AssistantLauncher", () => ({ AssistantLauncher: () => null }));
vi.mock("@/components/hr/FirstPasswordGate", () => ({ FirstPasswordGate: () => null }));
vi.mock("@/components/hr/CompanySetupPrompt", () => ({ CompanySetupPrompt: () => null }));
vi.mock("@/components/hr/WorkspaceNav", () => ({ WorkspaceNav: () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));

import { AppShell } from "./AppShell";

const hrAdmin = {
  user: { id: "u-1" }, profile: { full_name: "عماد", job_title: "مدير الشركة", tenant_id: "t-1" },
  roles: ["company_admin"], isMaster: false, blocked: [], suspension: null, tenantId: "t-1", screens: null,
  canApprove: true, isHr: true, isDispatcher: false, isCourier: false,
};
const employee = { ...hrAdmin, roles: ["employee"], isHr: false, canApprove: false, isDispatcher: false };
const starterFeatures = ["attendance", "missions", "permissions", "notifications"];

beforeEach(() => { state.path = "/payroll"; state.me = hrAdmin; state.features = starterFeatures; state.plan = "ستارتر"; });
afterEach(cleanup);

describe("a module outside the company package says so instead of blaming the role", () => {
  it("names the package and offers the upgrade path on a Starter package", () => {
    render(<AppShell />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("مسير الرواتب وقسائم الموظفين غير مشمولة في باقة ستارتر");
    expect(screen.getByRole("link", { name: "قارن الباقات واطلب الترقية" })).toHaveAttribute("href", "/pricing");
    expect(screen.queryByText("هذه الصفحة غير متاحة لدورك")).not.toBeInTheDocument();
  });
  it("keeps the package-gated screen in the menu as a locked item", () => {
    render(<AppShell />);
    expect(screen.getByRole("link", { name: "مسير الرواتب — غير مشمولة في باقتك" })).toHaveAttribute("href", "/payroll");
  });
  it("shows the real page once the package includes the feature", () => {
    state.features = [...starterFeatures, "payroll"];
    render(<AppShell />);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    const payrollLinks = screen.getAllByRole("link", { name: "مسير الرواتب" });
    expect(payrollLinks.length).toBeGreaterThan(0);
    expect(payrollLinks[0]).toHaveAttribute("href", "/payroll");
  });
  it("keeps the role message for a user whose role has no access, and hides that screen from the menu", () => {
    state.me = employee;
    render(<AppShell />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("هذه الصفحة غير متاحة لدورك");
    expect(screen.queryByRole("link", { name: /مسير الرواتب/ })).not.toBeInTheDocument();
  });
  it("names the package on a report screen too", () => {
    state.path = "/attendance-report";
    render(<AppShell />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("تقارير الحضور المتقدمة والتصدير غير مشمولة في باقة ستارتر");
  });
});
